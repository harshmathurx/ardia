import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ComponentProps, type ReactNode, type RefObject } from "react";
import { DeckLookProbe } from "./DeckLookProbe";
import { deckHitAccepted, newTab as openNewTab, switchDeckIncognito } from "../../state/browse/store";
import { actionWords, destinationWords, incognitoWords } from "../../lib/sharedWords";
import { IncognitoLook } from "../ui/theme";
import { GlassPrivacy } from "../ui/LookViews";
import { useDeckOwnsBar, useSheet, useSurface } from "../../state/browse/hooks";
import { useHeldDeckOrder, useHeldRootSize, useHeldSearchOpen } from "../../state/browse/deckHold";
import { beginInteraction, countRender, INTERACTION_WINDOW_MS, interactionPerfEnabled, markNextUiFrame, markTiming } from "../../state/app/interactionPerf";
import { Keyboard, Platform, StyleSheet, useWindowDimensions, View, type ViewInstance } from "react-native";
import type { Rect } from "../../lib/menuPlace";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import Animated, { cancelAnimation, Easing, runOnJS, runOnUI, useAnimatedProps, useAnimatedReaction, useAnimatedStyle, useDerivedValue, useSharedValue, withSpring, withTiming, type SharedValue } from "react-native-reanimated";
import { countUsage } from "../../state/telemetry/telemetry";
import { haptics } from "../../state/app/haptics";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { labTrace, markShownFrame, traceSlice } from "../../platform/lab";
import { measuredOr } from "../../state/app/rootSize";
import {
  DECK,
  deckCardAt,
  deckGeometry,
  archiveCardEdgeY,
  deckScrollActionTarget,
  DECK_CHROME_FROM,
  deckChromeOpacity,
  deckLeading,
  deckIsTap,
  deckDragKind,
  deckLift,
  deckScrollDuringDrag,
  deckScrollAfterChange,
  deckFlyAway,
  deckFlyGoneLift,
  deckFlyPush,
  deckLeaveGoneMs,
  deckLeaveSlotsNow,
  deckSettleTarget,
  deckSettleVelocity,
  deckShouldClose,
  focusedIndex,
  initialDeckScroll,
  openingDeckScroll,
  deckSlotsNow,
  mergeDeckOrder,
  type DeckLeave,
  type DeckLeaving,
  type DeckSlots,
  type DeckGeometry,
} from "../../lib/deckGeometry";
import {
  beginOpeningTab,
  closeAllFromDeck,
  closeTabFromDeck,
  stayIncognito,
  consumeDeckEntrance,
  peekDeckEntrance,
  deckEntered,
  deckMotionDone,
  leaveIncognito,
  newIncognitoTab,
  newRegularTab,
  newTab,
  openArchive,
  openSpaces,
  openTab,
  reopenLastClosed,
  stopOpeningTab,
  unveilOpeningPage,
  useBrowse,
  whenPageCoverHidden,
  whenPageLaidOut,
  noteCutCard,
  clearCutCard,
} from "../../state/browse/store";
import { menuOpenedHaptic } from "../../state/browse/tabMenus";
import { useCanReopen, useHasArchivedTabs, useIncognito, usePrivateCount, useShownSpace } from "../../state/tabs/hooks";
import { archiveCardLayout, chromeLayout, ConfirmSheet, deckChromeLayout, DeckLookBackdrop, iPhoneOr, DeckLookBackdropBase, FrostSource, GlassSource, measureAnchor, Menu, menuExitMs, MenuFloorProvider, moveTo, pointPlacer, Portal, ScrollActions, Shade, space, tabsCurve, tabsLayout, tabsMotion, type Confirmation, type MenuItem, useDesign, useFocusReturn, useReduceMotion, usesGlass, useTheme } from "../ui";
import { openSettings } from "../../state/settings/hooks";
import { confirmInSheet, nativeMenus } from "../ui/MenuTrigger";
import { useSyncEnabled } from "../../state/sync/hooks";
import { isTabPinned, sendTargetsFor, spaceMoveTargets } from "../../state/sync/actions";
import { currentTabs } from "../../state/tabs/store";
import { tabMatchesQuery, type BrowserTab } from "../../state/tabs/tabModels";
import { DeckBar } from "./DeckBar";
import { cardMenuItems as deckCardMenu, cardOpen, coverFrame, DECK_PHASE, DeckCard, leavingZ, OPENING_CARD_MOTION, OPENING_CARD_RESPONSE, OpeningCard, type CardOpen, type DeckMotion, type Reads } from "./DeckCard";
import { ContainedDeckCard, containedCards, containedDeckScroll } from "./ContainedDeck";
import { iconRoles, LookBackdrop, MotionView, pageReportsDrawn, type MotionCurve } from "../ui";
import { hideArchiveCard, offerArchiveCard, offerArchiveCardNow, showArchiveCardNow, useArchiveCardShowing } from "../../state/browse/archiveCard";
import { sendDeckCommand, takeDeckCommand, useDeckCommand } from "../../state/browse/deckCommands";
import { ArchiveIntervalCard } from "./ArchiveIntervalCard";
import { DeckBottomBar } from "./DeckBottomBar";
import { useBottomBarLayout } from "../ui/useBottomBarLayout";
import { DeckHeader, deckHeaderBottom } from "./DeckHeader";
import { deckLook } from "./deckLook";
import { tabSwitchCuts } from "../../state/browse/tabSwitch";
import { linearGradientCss } from "../../lib/gradient";
import { DeckEmpty, IncognitoChip } from "./DeckChrome";
import { MaterialDeckCard } from "./MaterialDeckCard";
import { MaterialDeckBackdrop, MaterialDeckChrome, MaterialDeckEmpty } from "./MaterialDeckChrome";
import { MATERIAL_DECK, materialBottomRowCenter, materialCloseAt, materialDeckGeometry } from "./MaterialDeckLayout";
import { materialDuration, materialMove, materialSize } from "../ui/materialTokens";
import { PageBarGhost } from "../browsing/PageBarGhost";
import { materialMenuWidth } from "../ui/MaterialSurfaces";
import { useMaterialBarHosted } from "../browsing/PersistentMaterialBar";
import { screenCornerRadius } from "../../state/app/displayCorner";
import { TabGrid, type GridFrame } from "./TabGrid";
import { tabGridMotion } from "./tabGridLayout";
import { useDeckGrid } from "../../state/browse/deckGrid";
import { arriveFromDeck, dropPreparedDestination, liftDestination, prepareDestination, pressDestination, takeDestinationAction } from "../../state/browse/destination";
import { pressDeckPlus } from "../../state/search/standbyReveal";
import { deckPull, deckPullGrowing, endDeckPull, growDeckPull, pageBarPreviewShown, pageBarShown, peekDeckPullEntrance, previewPageBar, publishDeckStandby, releaseDeckOnHideOnUI, showGrowingPage, takeDeckPullEntrance } from "../../state/browse/deckPull";
import { cardHitSeq, currentPhoneGeneration, DECK_HIT_LABELS, deckAwaitsEntrance, deckCardLift, deckChromeOwned, deckChromeTurn, deckCommandPending, deckLiftCurrent, settleDeckCommand, deckGeometryChanged, deckHitMark, deckLive, deckOwnsInput, deckRevisionOf, dropDeckHits, followDeckChromeOnUI, forgetPreparedDeck, markDeckEntranceCommitted, peekDeckHit, prepareDeck, takeDeckCardHit, takeDeckHit, useDeckHits, usePhoneTurn, type DeckCardLift, type DeckHitCommand } from "../../state/browse/deckTurn";
import { UiFrameMark, uiFrameMarkStyle } from "../ui/UiFrameMark";
import { DECK_PULL, pullTarget, stackPullTarget } from "../../lib/deckPull";
import { glassFadeMs } from "../ui/motion";
import { barSpanCenter } from "../../lib/bottomBarSpan";
import { useBarGlyphFade, useDeckPulled } from "./deckPulled";

type Phase = { kind: "opening" | "settled" | "closing"; id: string | null };

type DeckPrivateBackdrop = "instant" | "fade" | null;

export const deckGlassPrivately = (incognito: boolean, side: boolean, privateBackdrop: DeckPrivateBackdrop) => incognito || side || privateBackdrop !== null;

const SETTLED: Phase = { kind: "settled", id: null };

type LeavingCard = { id: string; tab: BrowserTab; at: number };

const NO_LEAVING_CARDS: LeavingCard[] = [];
const NO_LEAVING: DeckLeaving = {};

export function deckShownIds(order: readonly string[], leaving: readonly LeavingCard[]): string[] {
  if (!leaving.length) return order as string[];
  const shown = [...order];
  for (const card of [...leaving].sort((a, b) => a.at - b.at)) shown.splice(Math.min(Math.max(card.at, 0), shown.length), 0, card.id);
  return shown;
}

export const deckOpeningScroll = (index: number, count: number, centred: boolean) => (centred ? index : openingDeckScroll(index, count, true));

const deckScrollFor = (ids: readonly string[], target: string | null, centred = false) => {
  const index = target ? ids.indexOf(target) : -1;
  return index >= 0 ? deckOpeningScroll(index, ids.length, centred) : initialDeckScroll(ids.length);
};

const entrancePhase = (ids: readonly string[], target: string | null): Phase => (target && ids.includes(target) ? { kind: "opening", id: target } : SETTLED);

const sameOrder = (a: readonly string[], b: readonly string[]) => a.length === b.length && a.every((id, index) => id === b[index]);

export const TabDeck = memo(function TabDeck() {
  countRender("TabDeck");
  const measuresInteractions = interactionPerfEnabled();
  const deckSurface = useSurface();
  const shown = deckSurface === "deck";
  const insets = useSafeAreaInsets();
  const window = useWindowDimensions();
  const root = useHeldRootSize();
  const { width, height } = measuredOr(root, window);
  const design = useDesign();
  const deckBarLayout = useBottomBarLayout(width, design === "redesigned" ? chromeLayout.barSideInset : tabsLayout.barSideInset - 4);
  const deckBarSpan = deckBarLayout.span;
  const redesigned = design === "redesigned";
  const darkLook = useTheme().dark;
  const material = design === "material";
  const materialBarHosted = useMaterialBarHosted();
  const searchChrome = redesigned || material;
  const glassChrome = redesigned && usesGlass();
  const gridAvailable = redesigned;
  const gridChosen = useDeckGrid();
  const grid = gridAvailable && gridChosen;
  const pulls = redesigned;
  const safeSide = Math.max(insets.left, insets.right);
  const incognito = useIncognito();
  const sided = redesigned || material;
  const wantedSide = sided && incognito;
  const [side, setSide] = useState(wantedSide);
  const { tabs: allTabs, selectedId: heldSelected } = useHeldDeckOrder();
  const archiveOffered = useArchiveCardShowing();
  const archiveCard = archiveOffered && !side && !redesigned;
  const g = useMemo(
    () => (material ? materialDeckGeometry(width, height, insets.top, insets.bottom, safeSide, Platform.OS, deckHeaderBottom(), DECK_SCREEN_CORNER()) : deckGeometry(width, height, insets.top, insets.bottom, safeSide, Platform.OS, design, deckHeaderBottom(), DECK_SCREEN_CORNER(), "arc")),
    [width, height, insets.top, insets.bottom, safeSide, design],
  );
  useEffect(() => labTrace(`PAGELAB deck frame ${Math.round(width)}x${Math.round(height)} window ${Math.round(window.width)}x${Math.round(window.height)} insets ${insets.top}/${insets.bottom}`), [width, height, window.width, window.height, insets.top, insets.bottom]);
  const [deckHeight, setDeckHeight] = useState(height);
  const shownSpace = useShownSpace();
  const [needle, setNeedle] = useState("");
  const sideTabs = useMemo(() => (sided ? allTabs.filter((tab) => tab.isPrivate === side) : allTabs), [allTabs, sided, side]);
  const live = useMemo(() => (needle ? sideTabs.filter((tab) => tabMatchesQuery(tab, needle)) : sideTabs), [sideTabs, needle]);
  const privateCount = usePrivateCount();
  const canReopen = useCanReopen();
  const hasArchive = useHasArchivedTabs();
  const syncEnabled = useSyncEnabled();
  const [first] = useState(() => {
    const ids = live.map((t) => t.id);
    const target = shown ? (grid ? null : peekDeckEntrance()) : heldSelected;
    const index = target ? ids.indexOf(target) : -1;
    const phase = entrancePhase(ids, target);
    return {
      ids,
      phase,
      scroll: deckScrollFor(ids, target, material),
      shownPhase: shown ? phase : SETTLED,
      expanded: shown ? index : -1,
      progress: shown && index < 0 ? 1 : 0,
      cardsOpacity: shown && index >= 0 ? 1 : 0,
    };
  });
  const [order, setOrder] = useState<string[]>(first.ids);
  const [phase, setPhase] = useState<Phase>(first.phase);
  const [menu, setMenu] = useState<"plus" | "chip" | null>(null);
  const [chromeMenu, setChromeMenu] = useState(false);
  const [cardMenu, setCardMenu] = useState<{ id: string; x: number; y: number; control?: Rect; opener?: RefObject<ViewInstance | null> } | null>(null);
  const returnFocus = useFocusReturn();
  const cancelCardFocus = useRef<() => void>(() => undefined);
  const cardMenuAsked = useRef(0);
  useEffect(
    () => () => {
      cancelCardFocus.current();
      cardMenuAsked.current += 1;
    },
    [],
  );
  useEffect(() => {
    if (!shown) cardMenuAsked.current += 1;
  }, [shown]);
  const [confirmation, setConfirmation] = useState<Confirmation | null>(null);
  if (cardMenu && !order.includes(cardMenu.id)) setCardMenu(null);
  const [leavingCards, setLeavingCards] = useState<LeavingCard[]>(NO_LEAVING_CARDS);
  const leavingIds = useRef(new Set<string>());
  const [anchor, setAnchor] = useState(() => focusedIndex(first.scroll, first.ids.length));
  const [gridLayer, setGridLayer] = useState(grid);
  const [stackLayer, setStackLayer] = useState(!grid);
  const syncedShown = useRef(shown);
  const syncedTabs = useRef(sideTabs);
  if (side !== wantedSide && (!shown || syncedShown.current !== shown)) setSide(wantedSide);
  const pulledIn = useRef(false);
  if (syncedShown.current !== shown) pulledIn.current = shown && peekDeckPullEntrance() !== null;
  if (syncedShown.current !== shown || (!shown && syncedTabs.current !== sideTabs)) {
    const ids = sideTabs.map((t) => t.id);
    const target = shown ? (grid ? null : peekDeckEntrance()) : heldSelected;
    const nextAnchor = focusedIndex(deckScrollFor(ids, target, material), ids.length);
    const nextPhase = entrancePhase(ids, target);
    if (!sameOrder(order, ids)) setOrder(ids);
    if (nextAnchor !== anchor) setAnchor(nextAnchor);
    if (nextPhase.kind !== phase.kind || nextPhase.id !== phase.id) setPhase(nextPhase);
    if (!shown) {
      if (needle) setNeedle("");
      if (menu) setMenu(null);
      if (chromeMenu) setChromeMenu(false);
      if (cardMenu) setCardMenu(null);
      if (confirmation) setConfirmation(null);
      if (leavingCards.length) setLeavingCards(NO_LEAVING_CARDS);
      if (gridLayer !== grid) setGridLayer(grid);
      if (stackLayer === grid) setStackLayer(!grid);
    }
  }
  useLayoutEffect(() => {
    syncedShown.current = shown;
    syncedTabs.current = sideTabs;
  });
  const deckSheet = useSheet();
  const reduceMotion = useReduceMotion();
  const trayOpen = useHeldSearchOpen();
  const probeTouch = useRef<(touching: boolean) => void>(() => undefined);
  const touchChanged = useCallback((on: boolean) => probeTouch.current(on), []);
  const hidden = useRef(new Set<string>());
  const deckPhase = useSharedValue<number>(DECK_PHASE[first.shownPhase.kind]);
  const expandedIndex = useSharedValue(first.expanded);
  const enterPhase = (next: Phase, at: readonly string[] = order) => {
    deckPhase.value = DECK_PHASE[next.kind];
    expandedIndex.value = next.id ? at.indexOf(next.id) : -1;
    setPhase(next);
  };
  const chromeSettled = useSharedValue(first.phase.kind === "settled");
  const followChrome = (settled: boolean) => {
    "worklet";
    chromeSettled.value = settled;
    followDeckChromeOnUI(settled);
  };
  const settlePhase = () => {
    "worklet";
    deckPhase.value = DECK_PHASE.settled;
    expandedIndex.value = -1;
    followChrome(true);
  };
  const cutsAway = tabSwitchCuts();
  const poseTurn = useSharedValue(0);
  const chromeCutAway = useAnimatedStyle(() => ({ opacity: cutsAway && deckPhase.value === DECK_PHASE.closing ? 0 : 1 }));
  const scroll = useSharedValue(first.scroll);
  const scaleProgress = useSharedValue(first.progress);
  const positionProgress = useSharedValue(first.progress);
  const dragIndex = useSharedValue(-1);
  const dragLift = useSharedValue(0);
  const leaving = useSharedValue<DeckLeaving>(NO_LEAVING);
  const flyClock = useSharedValue(0);
  const covering = useSharedValue("");
  const [openingCard, setOpeningCard] = useState<{ id: string; x: number; y: number; path: CardOpen } | null>(null);
  const orderIds = useSharedValue<readonly string[]>(first.ids);
  const shiftBy = useSharedValue(0);
  const fromSlots = useSharedValue<DeckSlots>({});
  const gap = useSharedValue(1);
  const pulled = useDeckPulled({ orderIds, phase: deckPhase, expandedIndex, scaleProgress, positionProgress, covering });
  const motion = useMemo<DeckMotion>(
    () => ({ orderIds, shiftBy, fromSlots, gap, phase: pulled.phase, expandedIndex: pulled.expandedIndex, scroll, scaleProgress: pulled.scaleProgress, positionProgress: pulled.positionProgress, riseProgress: pulled.riseProgress, revealProgress: pulled.revealProgress, dragIndex, dragLift, leaving, flyClock, covering: pulled.covering }),
    [orderIds, shiftBy, fromSlots, gap, pulled.phase, pulled.expandedIndex, scroll, pulled.scaleProgress, pulled.positionProgress, pulled.riseProgress, pulled.revealProgress, dragIndex, dragLift, leaving, flyClock, pulled.covering],
  );
  const tabs = useMemo(() => new Map(live.map((t) => [t.id, t])), [live]);
  const shownIds = useMemo(() => deckShownIds(order, leavingCards), [order, leavingCards]);
  const contained = containedDeckScroll();
  const DeckCardView = contained ? ContainedDeckCard : material ? MaterialDeckCard : DeckCard;
  const pulling = pulled.pulling;
  const waking = pulled.waking;
  const pulledSlide = pulled.revealProgress;
  const cardsOpacity = useSharedValue(first.cardsOpacity);
  const backdropStyle = useAnimatedStyle(
    () => ({ opacity: pulls || deckPhase.value === DECK_PHASE.closing ? 1 : material ? cardsOpacity.value : Math.min(1, positionProgress.value * BACKDROP_LEAD) }),
    [pulls, material],
  );
  const sideFade = useSharedValue(1);
  const sideFadeStyle = useAnimatedStyle(() => ({ opacity: sideFade.value }));
  const handedOverAway = useSharedValue(0);
  const parked = pulls && !shown;
  const handOverStyle = useAnimatedStyle(() => ({ transform: [{ translateX: handedOverAway.value * HANDED_OVER_AWAY + (parked && !waking.value ? HANDED_OVER_AWAY : 0) }] }), [parked]);
  useEffect(() => {
    if (!shown) handedOverAway.value = 0;
  }, [shown]);
  const cardsStyle = useAnimatedStyle(() => {
    if (!redesigned) return { opacity: cardsOpacity.value };
    return { opacity: waking.value ? 1 : cardsOpacity.value * sideFade.value };
  }, [redesigned]);
  const chromeProgress = pulled.revealProgress;
  const chromeOpacity = useDerivedValue(() => deckChromeOpacity(chromeProgress.value));
  const barGlyphFade = useBarGlyphFade(pulling, chromeOpacity);
  const chromeStyle = useAnimatedStyle(() => ({ opacity: chromeOpacity.value }));
  const chromeGlassHeld = cutsAway && glassChrome;
  const moreOpener = useRef<(() => void) | null>(null);
  const spacesOpener = useRef<(() => void) | null>(null);
  const searchOpener = useRef<(() => void) | null>(null);
  const restsPosed = cutsAway && pulls;
  const phoneTurn = usePhoneTurn((s) => s.generation);
  const deckRevision = deckRevisionOf(incognito, shownSpace);
  useLayoutEffect(() => {
    if (shown) return;
    if (!pulls || !heldSelected || !order.includes(heldSelected)) prepareDeck(null);
    else prepareDeck({ tabId: heldSelected, order, revision: deckRevision });
  }, [shown, pulls, heldSelected, order, deckRevision, phoneTurn]);
  useEffect(() => () => forgetPreparedDeck(), []);
  const geometryKnown = useRef(false);
  useLayoutEffect(() => {
    if (!geometryKnown.current) {
      geometryKnown.current = true;
      return;
    }
    deckGeometryChanged();
  }, [g, deckHeight, width, insets.bottom]);
  const deckShownNow = useSharedValue(shown);
  useLayoutEffect(() => {
    deckShownNow.value = shown;
    if (chromeGlassHeld && shown) pageBarShown.value = 0;
  }, [shown, deckShownNow]);
  const heldHeaderStyle = useAnimatedStyle(() => ({ opacity: pulling.value || deckShownNow.value || deckLive.value !== 0 ? chromeOpacity.value : 0 }));
  const heldBarStyle = useAnimatedStyle(() => ({ opacity: pulling.value || deckShownNow.value || deckLive.value !== 0 ? barGlyphFade.value * (deckPull.cut.value || deckShownNow.value ? 1 - pageBarShown.value : 1) : 0 }));
  const deckOwnership = useAnimatedProps<{ pointerEvents: "auto" | "none"; importantForAccessibility: "auto" | "no-hide-descendants" }>(
    () => ({
      pointerEvents: deckLive.value !== 0 || shown ? "auto" : "none",
      importantForAccessibility: deckLive.value !== 0 || shown ? "auto" : "no-hide-descendants",
    }),
  );
  useLayoutEffect(() => {
    runOnUI(followChrome)(phase.kind === "settled");
  }, [phase.kind]);
  const chromeOwnership = useAnimatedProps<{ pointerEvents: "box-none" | "none"; importantForAccessibility: "auto" | "no-hide-descendants" }>(() => {
    const open = deckChromeOwned(deckLive.value, deckChromeTurn.value, chromeSettled.value);
    return { pointerEvents: open ? "box-none" : "none", importantForAccessibility: open ? "auto" : "no-hide-descendants" };
  });
  const liveShown = useAnimatedStyle(() => ({ opacity: deckLive.value !== 0 ? 1 : 0 }));
  const drawnShown = useAnimatedStyle(() => ({ opacity: deckLive.value !== 0 && handedOverAway.value === 0 && (!parked || waking.value) ? 1 : 0 }), [parked]);
  const chipStyle = useAnimatedStyle(() => ({ opacity: dragIndex.value >= 0 ? 0 : deckChromeOpacity(positionProgress.value) }));

  const searchedFor = useRef(needle);
  const spaceShown = useRef(shownSpace);
  const sideShown = useRef(side);
  const sideLeaving = useRef(false);
  const sideEntering = useRef(false);
  const sideScrolls = useRef<{ normal: number | null; incognito: number | null }>({ normal: null, incognito: null });
  const openingId = useRef<string | null>(null);
  const handedOver = useRef<string | null>(null);
  const openPath = useRef<CardOpen>("deckCard");
  const stopDrawnWait = useRef<() => void>(() => undefined);
  const coverPending = useRef<string | null>(null);
  const landingCap = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const landing = useSharedValue(false);
  const touching = useSharedValue(false);

  const placeCards = (ids: readonly string[], at: number) =>
    runOnUI((next: readonly string[], to: number) => {
      "worklet";
      fromSlots.value = {};
      shiftBy.value = 0;
      gap.value = 1;
      leaving.value = {};
      cancelAnimation(flyClock);
      dragIndex.value = -1;
      dragLift.value = 0;
      orderIds.value = next;
      scroll.value = to;
    })(ids, at);

  useLayoutEffect(() => {
    if (shown) return;
    if (grown.current && !grown.current.opened) endGrown();
    hidden.current.clear();
    leavingIds.current.clear();
    openingId.current = null;
    landing.value = false;
    covering.value = "";
    prepared.current = null;
    coverPending.current = null;
    clearTimeout(landingCap.current);
    stopDrawnWait.current();
    setOpeningCard(null);
    const standbyScroll = deckScrollFor(order, heldSelected, material);
    placeCards(order, standbyScroll);
    deckPhase.value = DECK_PHASE.settled;
    expandedIndex.value = -1;
    scaleProgress.value = restsPosed ? 1 : 0;
    positionProgress.value = restsPosed ? 1 : 0;
    cardsOpacity.value = 0;
    touching.value = false;
    runOnUI(releaseDeckOnHideOnUI)();
    dropDeckHits();
    const standbyIndex = heldSelected ? order.indexOf(heldSelected) : -1;
    const tile = gridFocus.current;
    if (!pulls || !heldSelected || standbyIndex < 0) publishDeckStandby(null);
    else if (grid) publishDeckStandby(tile?.id === heldSelected ? pullTarget(heldSelected, g.width, g.height, tile.frame, tabsLayout.cardRadius, g.screenCorner) : null);
    else publishDeckStandby(stackPullTarget(g, heldSelected, standbyIndex, standbyScroll, 0), { ids: order, scroll: standbyScroll, g });
  }, [shown, order, heldSelected, pulls, grid, g, restsPosed, phoneTurn]);

  const gridFocus = useRef<{ id: string; frame: GridFrame } | null>(null);
  const gridFocused = (id: string, frame: GridFrame) => {
    gridFocus.current = { id, frame };
    if (!shown && pulls && grid) publishDeckStandby(id === heldSelected ? pullTarget(id, g.width, g.height, frame, tabsLayout.cardRadius, g.screenCorner) : null);
  };
  const gridPullStyle = useAnimatedStyle(() => ({ opacity: pulling.value ? Math.min(1, Math.max(0, pulledSlide.value)) : 1 }));

  useEffect(
    () => () => {
      publishDeckStandby(null);
      runOnUI(releaseDeckOnHideOnUI)();
      if (grown.current) endGrown();
    },
    [],
  );

  useLayoutEffect(() => {
    if (!shown) return;
    markShownFrame("deck");
    spaceShown.current = shownSpace;
    sideShown.current = side;
    sideScrolls.current = { normal: null, incognito: null };
    searchedFor.current = needle;
    publishDeckStandby(null);
    const pulledEntrance = takeDeckPullEntrance();
    const entrance = peekDeckEntrance();
    const index = entrance ? order.indexOf(entrance) : -1;
    const cuts = tabSwitchCuts();
    const entranceSettles = pulledEntrance !== null || !entrance || index < 0 || grid || cuts;
    if (pulledEntrance && pulledEntrance.phone !== currentPhoneGeneration()) {
      labTrace("PAGELAB deck entrance committed after the screen layout changed, its early taps are dropped");
      endDeckPull();
      markDeckEntranceCommitted(0, true);
      return;
    }
    markDeckEntranceCommitted(pulledEntrance?.turn ?? 0, entranceSettles);
    if (pulledEntrance) {
      const early = peekDeckHit();
      const posed = early?.control === "card" && early.posedTurn === poseTurn.value && deckPhase.value === DECK_PHASE.closing;
      if (!posed) {
        deckPhase.value = DECK_PHASE.settled;
        expandedIndex.value = -1;
        scaleProgress.value = 1;
        positionProgress.value = 1;
      }
      cardsOpacity.value = 1;
      const queued = deckPull.openAfter.value;
      endDeckPull();
      if (queued) sendDeckCommand({ kind: "open", tabId: queued, tappedAt: Date.now() });
      return;
    }
    placeCards(order, index >= 0 ? deckOpeningScroll(index, order.length, material) : initialDeckScroll(order.length));
    if (entranceSettles) {
      if (phase.kind !== "settled") setPhase(SETTLED);
      deckPhase.value = DECK_PHASE.settled;
      expandedIndex.value = -1;
      scaleProgress.value = 1;
      positionProgress.value = 1;
      cardsOpacity.value = cuts ? 1 : withTiming(1, { duration: tabsMotion.fade });
      if (entrance && (grid || cuts)) deckMotionDone(entrance);
      markTiming("deck motion");
      markTiming("deck taps");
      return;
    }
    beginInteraction("deck open", INTERACTION_WINDOW_MS.deckOpen);
    deckPhase.value = DECK_PHASE.opening;
    expandedIndex.value = index;
    scaleProgress.value = 0;
    positionProgress.value = 0;
    markTiming("deck motion");
    if (pulls) deckEntered(entrance);
    cardsOpacity.value = 1;
    scaleProgress.value = moveTo(1, tabsMotion.openScale);
    positionProgress.value = moveTo(1, tabsMotion.openPosition, (finished) => {
      "worklet";
      if (!finished) return;
      settlePhase();
      runOnJS(setPhase)(SETTLED);
      runOnJS(markTiming)("deck taps", Date.now());
      runOnJS(deckMotionDone)(entrance);
    });
    return () => deckEntered(entrance);
  }, [shown]);

  const earlyHit = useDeckHits((s) => s.hit);
  useLayoutEffect(() => {
    if (!earlyHit || !shown) return;
    if (takeDeckHit(earlyHit)) runEarlyHit(earlyHit);
    settleDeckCommand(earlyHit.turn);
  }, [earlyHit, shown]);

  useEffect(() => {
    if (!shown) return;
    consumeDeckEntrance();
    if (redesigned) return;
    if (pulledIn.current) offerArchiveCardNow(order.length);
    else offerArchiveCard(order.length);
    return () => void hideArchiveCard();
  }, [shown]);

  const shiftDeck = (ids: readonly string[], target: number, shift: number, expanded: number, keeps: boolean, faded: boolean, joining: { id: string; spec: DeckLeave } | null) => {
      "worklet";
      const was = leaving.value;
      const carried = deckLeaveSlotsNow(was, fromSlots.value, shiftBy.value, gap.value);
      const slots: Record<string, number> = { ...deckSlotsNow(orderIds.value, fromSlots.value, shiftBy.value, gap.value), ...carried };
      const still: Record<string, DeckLeave> = {};
      for (const id of Object.keys(was)) still[id] = { ...was[id]!, at: carried[id]! + shift };
      if (joining) {
        if (Object.keys(was).length === 0) {
          flyClock.value = 0;
          flyClock.value = withTiming(FLY_CLOCK_SPAN_MS, { duration: FLY_CLOCK_SPAN_MS, easing: Easing.linear });
        }
        still[joining.id] = { ...joining.spec, t0: flyClock.value };
        dragIndex.value = -1;
        dragLift.value = 0;
      }
      fromSlots.value = slots;
      leaving.value = still;
      shiftBy.value = shift;
      if (keeps) expandedIndex.value = expanded;
      orderIds.value = ids;
      scroll.value = target;
      gap.value = 0;
      gap.value = faded ? withTiming(1, { duration: tabsMotion.fade }) : material ? materialMove(1, "emphasized", materialDuration.short4) : withSpring(1, tabsMotion.gapClose);
  };
  const moveCards = (next: readonly string[], to: number, by: number, expandedAt: number, keepsExpanded: boolean, reduced: boolean, leave: { id: string; spec: DeckLeave } | null) =>
    runOnUI(shiftDeck)(next, to, by, expandedAt, keepsExpanded, reduced, leave);

  useEffect(() => {
    if (!shown) {
      sideLeaving.current = false;
      sideEntering.current = false;
      sideFade.value = 1;
      return;
    }
    if (side === wantedSide) {
      if (sideLeaving.current && sideShown.current === side) {
        sideLeaving.current = false;
        sideFade.value = withTiming(1, { duration: tabsMotion.fade });
      }
      return;
    }
    sideLeaving.current = true;
    let current = true;
    const swap = () => {
      if (current) setSide(wantedSide);
    };
    sideFade.value = withTiming(0, { duration: tabsMotion.sideLeave }, (finished) => {
      "worklet";
      if (finished) runOnJS(swap)();
    });
    return () => {
      current = false;
    };
  }, [shown, wantedSide, side]);

  useEffect(() => {
    if (!shown) return;
    const ids = live.flatMap((t) => (leavingIds.current.has(t.id) ? [] : [t.id]));
    const alive = new Set(allTabs.map((t) => t.id));
    if (spaceShown.current !== shownSpace) {
      spaceShown.current = shownSpace;
      sideShown.current = side;
      searchedFor.current = needle;
      showNewSpace(ids, alive);
      if (sideLeaving.current && side === wantedSide) {
        sideLeaving.current = false;
        sideFade.value = withTiming(1, { duration: tabsMotion.fade });
      }
      return;
    }
    if (sideShown.current !== side) {
      sideScrolls.current[sideShown.current ? "incognito" : "normal"] = scroll.value;
      sideShown.current = side;
      searchedFor.current = needle;
      const kept = sideScrolls.current[side ? "incognito" : "normal"];
      showSide(ids, alive, kept === null ? initialDeckScroll(ids.length) : Math.min(Math.max(kept, 0), Math.max(ids.length - 1, 0)), sideLeaving.current);
      sideLeaving.current = false;
      if (!side && offerArchiveAgain(sideTabs.length)) countUsage("archive_card_reoffers");
      return;
    }
    const next = mergeDeckOrder(order, ids);
    const searched = searchedFor.current !== needle;
    searchedFor.current = needle;
    if (!searched && next.length === order.length && next.every((id, i) => id === order[i])) return;
    const before = scroll.value;
    const after = deckScrollAfterChange(order, next, before, searched);
    for (const id of hidden.current) if (!alive.has(id)) hidden.current.delete(id);
    const expanded = phase.id ? next.indexOf(phase.id) : -1;
    moveCards(next, after, after - before, expanded, phase.id !== null && coverPending.current !== phase.id, reduceMotion, null);
    setAnchor(Math.round(after));
    setOrder(next);
  }, [live]);

  useEffect(() => {
    if (!sideEntering.current) return;
    sideEntering.current = false;
    if (sideLeaving.current) return;
    sideFade.value = withTiming(1, { duration: tabsMotion.fade });
  }, [order]);

  const showNewSpace = (ids: string[], alive: ReadonlySet<string>) => {
    showSide(ids, alive, initialDeckScroll(ids.length));
    offerArchiveAgain(sideTabs.length);
  };

  const offerArchiveAgain = (openTabs: number) => !archiveOffered && !redesigned && offerArchiveCard(openTabs);

  const showSide = (ids: string[], alive: ReadonlySet<string>, to: number, faded = false) => {
    for (const id of hidden.current) if (!alive.has(id)) hidden.current.delete(id);
    runOnUI((next: readonly string[], at: number) => {
      "worklet";
      fromSlots.value = {};
      shiftBy.value = 0;
      leaving.value = {};
      cancelAnimation(flyClock);
      dragIndex.value = -1;
      dragLift.value = 0;
      orderIds.value = next;
      scroll.value = at;
      gap.value = 1;
    })(ids, to);
    leavingIds.current.clear();
    setLeavingCards(NO_LEAVING_CARDS);
    if (faded) sideEntering.current = true;
    else {
      cardsOpacity.value = 0;
      cardsOpacity.value = withTiming(1, { duration: tabsMotion.fade });
    }
    setAnchor(to);
    setOrder(ids);
  };

  const settledOpen = (id: string) => {
    openTab(id);
    markTiming("page live");
  };

  const command = useDeckCommand((s) => s.command);
  useEffect(() => {
    if (!command || !shown || phase.kind !== "settled") return;
    takeDeckCommand(command.id);
    const focused = focusedIndex(scroll.value, order.length);
    if (command.kind === "scroll") {
      const target = Math.min(Math.max(command.index, 0), Math.max(order.length - 1, 0));
      setAnchor(target);
      scroll.value = withSpring(target, tabsMotion.settle);
    }
    else if (command.kind === "closeFocused") close(focused, 0);
    else if (command.kind === "openFocused") open(focused);
    else if (command.kind === "open") {
      const at = order.indexOf(command.tabId);
      if (at >= 0) open(at, command.tappedAt);
    } else if (command.kind === "openSelected") {
      const selected = currentTabs().selectedId;
      const at = selected ? order.indexOf(selected) : -1;
      open(at >= 0 ? at : focused);
    }
    else if (command.kind === "lift") {
      if (grid) return;
      dragIndex.value = focused;
      dragLift.value = command.offset;
    } else if (!redesigned) showArchiveCardNow();
  }, [command, phase.kind, shown]);

  useEffect(() => () => void (openingId.current = null), []);
  const unpose = (turn: number) => {
    clearCutCard();
    previewPageBar(null);
    dropPreparedDestination();
    runOnUI((posed: number) => {
      "worklet";
      if (poseTurn.value !== posed || deckPhase.value !== DECK_PHASE.closing) return;
      pageBarShown.value = 0;
      pageBarPreviewShown.value = 0;
      deckPhase.value = DECK_PHASE.settled;
      expandedIndex.value = -1;
      scaleProgress.value = 1;
      positionProgress.value = 1;
    })(turn);
  };
  const open = (index: number, tappedAt?: number, posedTurn?: number) => {
    beginInteraction("card open", INTERACTION_WINDOW_MS.cardOpen);
    const id = order[index];
    if (!id || phase.kind !== "settled" || dragIndex.value === index || openingId.current !== null || useBrowse.getState().surface !== "deck") {
      if (posedTurn !== undefined) unpose(posedTurn);
      return;
    }
    markTiming("card tap", tappedAt);
    runOnUI(markNextUiFrame)("card motion");
    if (searchChrome) Keyboard.dismiss();
    if (grid || tabSwitchCuts() || (reduceMotion && !pulls)) {
      const cuts = tabSwitchCuts() && !grid;
      const turn = posedTurn ?? poseTurn.value + 1;
      if (cuts) {
        if (posedTurn === undefined) {
          poseTurn.value = turn;
          deckPhase.value = DECK_PHASE.closing;
          expandedIndex.value = index;
          scaleProgress.value = 0;
          positionProgress.value = 0;
        }
        noteCutCard(id, g.cardWidth);
        if (redesigned && posedTurn === undefined) {
          prepareDestination(id);
          runOnUI(liftDestination)(id);
        }
      }
      const held = cuts && redesigned ? takeDestinationAction(id) : null;
      settledOpen(id);
      if (cuts && (currentTabs().selectedId !== id || useBrowse.getState().surface !== "browsing")) unpose(turn);
      else if (cuts && redesigned) arriveFromDeck(id, held);
      return;
    }
    setMenu(null);
    const chosen = cardOpen();
    const path = pulls && chosen !== "coveringCard" ? "pulledCard" : chosen;
    if (path === "pulledCard" && !growDeckPull(stackPullTarget(g, id, index, scroll.value, 0), barBackWithPage, handOver, reduceMotion)) return;
    openPath.current = path;
    if (path === "coveringCard") {
      coverPending.current = id;
      deckPhase.value = DECK_PHASE.closing;
      setPhase({ kind: "closing", id });
    } else if (path === "pulledCard") setPhase({ kind: "closing", id });
    else enterPhase({ kind: "closing", id });
    openingId.current = id;
    handedOver.current = null;
    prepared.current = null;
    clearTimeout(landingCap.current);
    if (path === "pulledCard") {
      grown.current = { id, opened: false, steady: reduceMotion };
      handOverOnLoss(id);
      return;
    }
    if (path !== "deckCard") setOpeningCard({ id, x: deckLeading(g, index - scroll.value) + g.cardWidth / 2, y: g.cardCenterY, path });
    if (path === "coveringCard") return;
    if (path === "deckCard") setTimeout(() => prepareHandOver(id), PAGE_MOUNT_AFTER_GROWTH_MS);
    requestAnimationFrame(() => {
      if (openingId.current !== id) return;
      landing.value = true;
      scaleProgress.value = withSpring(0, tabsMotion.expand);
      positionProgress.value = withSpring(0, tabsMotion.expand, (finished) => {
        if (finished) runOnJS(handOver)(id);
      });
    });
    handOverOnLoss(id);
  };

  const handOverOnLoss = (id: string) => {
    landingCap.current = setTimeout(() => handOver(id), DECK_PULL.growLostMs);
  };

  const grown = useRef<{ id: string; opened: boolean; steady: boolean } | null>(null);
  const endGrown = () => {
    grown.current = null;
    scaleProgress.value = 0;
    positionProgress.value = 0;
    endDeckPull();
  };
  const barBackWithPage = (id: string) => {
    const now = grown.current;
    if (now?.id === id) {
      if (now.steady && now.opened && useBrowse.getState().opening === id && currentTabs().selectedId === id) settledOpen(id);
      else if (currentTabs().selectedId !== id) stopOpeningTab(id);
      endGrown();
    } else if (deckPullGrowing() === id) endDeckPull();
  };
  const openGrown = (id: string) => {
    const now = grown.current;
    if (now?.id === id) now.opened = true;
    showGrowingPage(id);
    if (now?.id === id && now.steady) return;
    settledOpen(id);
  };

  const handOverLanded = () => {
    if (openingId.current) handOver(openingId.current);
  };

  useAnimatedReaction(
    () => landing.value && Math.abs(scaleProgress.value) < CARD_LANDED && Math.abs(positionProgress.value) < CARD_LANDED,
    (landed, was) => {
      if (!landed || was) return;
      landing.value = false;
      scaleProgress.value = 0;
      positionProgress.value = 0;
      runOnJS(handOverLanded)();
    },
  );

  const prepared = useRef<{ id: string; ready: boolean; landed: boolean } | null>(null);
  const finishOpen = (id: string) => {
    if (openPath.current !== "deckCard") {
      if (openingId.current !== id) return;
      if (openPath.current === "coveringCard") handedOverAway.value = 1;
      if (openPath.current === "pulledCard") openGrown(id);
      else settledOpen(id);
      return;
    }
    requestAnimationFrame(() => {
      if (openingId.current === id) settledOpen(id);
    });
  };
  const prepareHandOver = (id: string, veiled = false) => {
    if (openingId.current !== id || prepared.current?.id === id) return;
    const state = { id, ready: false, landed: false };
    prepared.current = state;
    beginOpeningTab(id, veiled, openPath.current === "coveringCard" ? coverFrame(g).width : g.cardWidth);
    const ready = (inPlace: boolean) => {
      if (prepared.current !== state || state.ready) return;
      state.ready = true;
      if (!inPlace && openPath.current !== "coveringCard" && !tabs.get(id)?.isPrivate) countUsage("card_opens_waited");
      if (state.landed) finishOpen(id);
    };
    whenPageLaidOut(id, HANDOVER_CAP_MS, ready);
  };
  const coverDeck = (id: string) => {
    if (openingId.current !== id) return;
    coverPending.current = null;
    runOnUI((covered: string, expanded: number) => {
      "worklet";
      covering.value = covered;
      expandedIndex.value = expanded;
    })(id, order.indexOf(id));
    requestAnimationFrame(() => {
      if (openingId.current !== id) return;
      runOnUI(() => {
        "worklet";
        scaleProgress.value = 0;
        positionProgress.value = withSpring(0, tabsMotion.expand);
      })();
      prepareHandOver(id, true);
    });
    clearTimeout(landingCap.current);
    landingCap.current = setTimeout(() => landCoveringCard(id), COVERING_LANDING_CAP_MS);
  };
  const landCoveringCard = (id: string) => {
    if (openingId.current !== id || handedOver.current === id) return;
    clearTimeout(landingCap.current);
    positionProgress.value = 0;
    prepareHandOver(id);
    unveilOpeningPage(id);
    if (!pageReportsDrawn()) {
      handOver(id);
      return;
    }
    handedOver.current = id;
    stopDrawnWait.current = whenPageCoverHidden(id, COVER_LOST_MS, (reason) => {
      if (reason !== "drawn" && !tabs.get(id)?.isPrivate) countUsage("card_opens_waited");
      finishOpen(id);
    }, useBrowse.getState().openingCover);
  };
  const openingCardGrowing = (id: string) => {
    if (openPath.current === "coveringCard") {
      coverDeck(id);
      return;
    }
    covering.value = id;
    setTimeout(() => prepareHandOver(id), PAGE_MOUNT_AFTER_GROWTH_MS);
    setTimeout(() => handOver(id), criticalSpringLandsMs(OPENING_CARD_RESPONSE, CARD_LANDED));
  };

  const handOver = (id: string) => {
    if (openingId.current !== id || handedOver.current === id) return;
    handedOver.current = id;
    if (openPath.current !== "coveringCard") clearTimeout(landingCap.current);
    prepareHandOver(id);
    const state = prepared.current;
    if (!state || state.id !== id) return;
    state.landed = true;
    if (state.ready) finishOpen(id);
  };

  const closeKeepingSide = (id: string) => {
    const keepsSide = side && allTabs.some((other) => other.id !== id);
    closeTabFromDeck(id);
    if (keepsSide) stayIncognito();
  };

  const remove = (id: string) => {
    hidden.current.add(id);
    closeKeepingSide(id);
  };

  const finishLeaving = (id: string, closesDeck: boolean) => {
    leavingIds.current.delete(id);
    setLeavingCards((now) => now.filter((card) => card.id !== id));
    runOnUI((gone: string) => {
      "worklet";
      const { [gone]: _left, ...rest } = leaving.value;
      leaving.value = rest;
      if (Object.keys(rest).length === 0) cancelAnimation(flyClock);
    })(id);
    if (closesDeck) closeTabFromDeck(id);
  };

  const close = (index: number, startLift: number, velocity = 0) => {
    const id = order[index];
    const tab = id ? tabs.get(id) : undefined;
    if (!id || !tab || leavingIds.current.has(id)) return;
    hideArchiveCard();
    if (grid) {
      remove(id);
      return;
    }
    const next = order.filter((other) => other !== id);
    const before = scroll.value;
    const after = deckScrollAfterChange(order, next, before, false);
    const spec = flySpec(index, order.length, startLift, velocity);
    moveCards(next, after, after - before, -1, false, reduceMotion, { id, spec });
    flownOff(id, index, spec, next, after);
  };

  const flySpec = (index: number, count: number, startLift: number, velocity: number): DeckLeave => {
    "worklet";
    const away = deckFlyAway(g, 0);
    return { at: index, z: leavingZ(index), t0: 0, lift: startLift, away, push: deckFlyPush(velocity, startLift, away), response: tabsMotion.cardFlyAway, fadeMs: reduceMotion ? tabsMotion.fade : 0, last: index === count - 1 };
  };

  const flownOff = (id: string, index: number, spec: DeckLeave, next: readonly string[], after: number) => {
    const tab = tabs.get(id);
    if (leavingIds.current.has(id)) return;
    if (!tab) {
      finishLeaving(id, false);
      return;
    }
    const closesDeck = allTabs.filter((other) => other.id !== id).length === 0;
    leavingIds.current.add(id);
    setLeavingCards((now) => [...now, { id, tab, at: index }]);
    setAnchor(Math.round(after));
    setOrder([...next]);
    if (!closesDeck) closeKeepingSide(id);
    setTimeout(() => finishLeaving(id, closesDeck), deckLeaveGoneMs(spec, deckFlyGoneLift(spec, g.cardHeight)) + LEAVE_SLACK_MS);
  };

  const count = order.length;
  useAnimatedReaction(
    () => (touching.value ? focusedIndex(scroll.value, count) : -1),
    (focused, previous) => {
      if (focused >= 0 && previous !== null && previous >= 0 && focused !== previous) runOnJS(focusTick)();
    },
    [count],
  );
  const startScroll = useSharedValue(0);
  const vertical = useSharedValue(false);
  const touchDown = useSharedValue({ x: 0, y: 0, absoluteX: 0, absoluteY: 0 });
  const scrollFrom = useSharedValue(0);
  const tapFrom = useSharedValue({ x: 0, y: 0 });
  const barBandBottom = g.barCenterY - tabsLayout.barTouchClearance - g.height;
  const deckBarTop = g.barCenterY - deckChromeLayout.barCircle / 2;
  const bottomRowTop = g.height - materialBottomRowCenter(insets.bottom) - materialSize.fab / 2 - MATERIAL_DECK.keyboardGap;
  const showCardMenu = (index: number, x: number, y: number, control?: Rect, opener?: RefObject<ViewInstance | null>) => {
    if (phase.kind !== "settled" || !order[index]) return;
    cancelCardFocus.current();
    menuOpenedHaptic();
    hideArchiveCard();
    setMenu(null);
    setCardMenu({ id: order[index]!, x, y, control, opener });
  };
  const showHeldCardMenu = (index: number, x: number, y: number) => {
    cardMenuAsked.current += 1;
    showCardMenu(index, x, y);
  };
  const dismissCardMenu = (chosen?: boolean) => {
    const closing = cardMenu;
    setCardMenu(null);
    if (chosen || !closing?.opener) return;
    const { id, opener } = closing;
    cancelCardFocus.current = returnFocus(
      () => opener.current,
      () => latestActions.current.order.includes(id),
    );
  };
  const closeFromX = (index: number) => {
    const id = order[index];
    if (!id || phase.kind !== "settled" || leavingIds.current.has(id)) return;
    haptics.barPress();
    if (!tabs.get(id)?.isPrivate) countUsage("card_close_tapped");
    close(index, 0);
  };
  const settleAnchor = (target: number) => {
    if (deckWindow(target, count) !== deckWindow(anchor, count)) setAnchor(target);
  };
  const runEarlyHit = (hit: DeckHitCommand) => {
    labTrace(`PAGELAB ${hit.label} runs with the deck's entrance`);
    if (hit.control === "card") {
      const at = hit.tabId ? order.indexOf(hit.tabId) : -1;
      if (at >= 0) open(at, undefined, hit.posedTurn);
      else if (hit.posedTurn !== undefined) unpose(hit.posedTurn);
    } else if (hit.control === "more") moreOpener.current?.();
    else if (hit.control === "spaces") spacesOpener.current?.();
    else if (hit.control === "search") searchOpener.current?.();
    else if (hit.control === "plus") pressDeckPlus(hit.turn, openNewTab);
    else if (hit.control === "privacy") switchDeckIncognito();
  };
  const openOnTurn = (at: number, tappedAt?: number, posedTurn?: number, lift?: DeckCardLift) => {
    const id = order[at];
    if (!shown && posedTurn === undefined) return;
    if (lift && !deckLiftCurrent(lift)) {
      labTrace("PAGELAB deck-hit:card dropped, it was lifted in a deck turn or screen layout that has ended");
      if (posedTurn !== undefined) unpose(posedTurn);
      return;
    }
    if (shown || posedTurn === undefined || !id) {
      open(at, tappedAt, posedTurn);
      return;
    }
    if (!lift || lift.turn === 0 || !lift.deck) {
      unpose(posedTurn);
      return;
    }
    deckHitAccepted({ seq: cardHitSeq(), turn: lift.turn, phone: lift.phone, control: "card", label: "deck-hit:card", deck: lift.deck, tabId: id, posedTurn });
  };
  const gestureActions = useRef({ order, open: openOnTurn, unpose, flownOff, closeFromX, showHeldCardMenu, settleAnchor });
  useLayoutEffect(() => {
    gestureActions.current = { order, open: openOnTurn, unpose, flownOff, closeFromX, showHeldCardMenu, settleAnchor };
  });
  const panEnabled = !(pulls && reduceMotion && phase.kind === "closing");
  const longPressEnabled = !nativeMenus();
  const deckGesture = useMemo(() => {
    const barBand = { bottom: barBandBottom };
    const withCard = (id: string, act: (at: number) => void) => {
      const at = gestureActions.current.order.indexOf(id);
      if (at >= 0) act(at);
    };
    const openCard = (id: string) => withCard(id, (at) => gestureActions.current.open(at));
    const openPosedCard = (id: string, turn: number, lift: DeckCardLift) => {
      traceSlice("deck select");
      const at = gestureActions.current.order.indexOf(id);
      if (at < 0) gestureActions.current.unpose(turn);
      else gestureActions.current.open(at, undefined, turn, lift);
    };
    const flyOff = (id: string, at: number, spec: DeckLeave, next: readonly string[], after: number) => gestureActions.current.flownOff(id, at, spec, next, after);
    const closeCardFromX = (id: string) => withCard(id, (at) => gestureActions.current.closeFromX(at));
    const holdCardMenu = (id: string, x: number, y: number) => withCard(id, (at) => gestureActions.current.showHeldCardMenu(at, x, y));
    const anchorAt = (target: number) => gestureActions.current.settleAnchor(target);
    const pan = Gesture.Pan()
      .withTestId("deckPan")
      .enabled(panEnabled)
      .hitSlop(barBand)
      .minDistance(10)
      .onTouchesDown((_event, manager) => {
        if (!deckOwnsInput()) manager.fail();
      })
      .onBegin((e) => {
        touchDown.value = { x: e.x, y: e.y, absoluteX: e.absoluteX, absoluteY: e.absoluteY };
      })
      .onStart((e) => {
        const down = touchDown.value;
        const card = deckCardAt(g, count, scroll.value, down.x, down.y, anchor, DECK_MOUNT_REACH);
        if (measuresInteractions) runOnJS(beginInteraction)("deck scroll", INTERACTION_WINDOW_MS.deckScroll);
        startScroll.value = scroll.value;
        scrollFrom.value = e.absoluteX;
        touching.value = true;
        runOnJS(touchChanged)(true);
        runOnJS(hideArchiveCard)();
        if (deckDragKind(card, e.absoluteX - down.absoluteX, e.absoluteY - down.absoluteY) === "lift") {
          vertical.value = true;
          dragIndex.value = card;
          dragLift.value = deckLift(e.absoluteY - down.absoluteY);
          return;
        }
        vertical.value = false;
      })
      .onUpdate((e) => {
        const down = touchDown.value;
        if (vertical.value) {
          dragLift.value = deckLift(e.absoluteY - down.absoluteY);
          return;
        }
        scroll.value = deckScrollDuringDrag(g, startScroll.value, e.absoluteX - scrollFrom.value, count);
      })
      .onEnd((e) => {
        if (vertical.value) {
          touching.value = false;
          const card = dragIndex.value;
          if (deckShouldClose(e.absoluteY - touchDown.value.absoluteY, e.velocityY, g.cardHeight)) {
            runOnJS(flickTick)();
            const ids = orderIds.value;
            const id = ids[card];
            if (id !== undefined && !(id in leaving.value)) {
              const spec = flySpec(card, ids.length, dragLift.value, e.velocityY);
              const next = ids.filter((other) => other !== id);
              const before = scroll.value;
              const after = deckScrollAfterChange(ids, next, before, false);
              shiftDeck(next, after, after - before, -1, false, reduceMotion, { id, spec });
              runOnJS(flyOff)(id, card, spec, next, after);
            }
            runOnJS(touchChanged)(false);
          } else {
            dragLift.value = withSpring(0, tabsMotion.release, (finished) => {
              if (finished) dragIndex.value = -1;
              runOnJS(touchChanged)(false);
            });
          }
          return;
        }
        const target = deckSettleTarget(g, scroll.value, e.velocityX, count);
        const settled = () => {
          "worklet";
          touching.value = false;
          runOnJS(anchorAt)(target);
          runOnJS(touchChanged)(false);
        };
        scroll.value = reduceMotion
          ? withTiming(target, { duration: tabsMotion.fade, easing: tabsCurve.easeOut }, settled)
          : withSpring(target, { ...tabsMotion.settle, velocity: deckSettleVelocity(g, scroll.value, target, e.velocityX) }, settled);
      });
    const longPress = Gesture.LongPress()
      .withTestId("deckLongPress")
      .enabled(longPressEnabled)
      .hitSlop(barBand)
      .minDuration(tabsMotion.longPress)
      .onTouchesDown((_event, manager) => {
        if (!deckOwnsInput()) manager.fail();
      })
      .onStart((e) => {
        const card = deckCardAt(g, count, scroll.value, e.x, e.y, anchor, DECK_MOUNT_REACH);
        const id = card >= 0 ? orderIds.value[card] : undefined;
        if (id !== undefined) runOnJS(holdCardMenu)(id, e.absoluteX, e.absoluteY);
      });
    const tap = Gesture.Manual()
      .withTestId("deckTap")
      .hitSlop(barBand)
      .onTouchesDown((e) => {
        const touch = e.allTouches[0];
        if (!touch) return;
        tapFrom.value = { x: touch.x, y: touch.y };
        if (!cutsAway || grid || deckCommandPending()) return;
        const pressed = deckCardAt(g, count, scroll.value, touch.x, touch.y, anchor, DECK_MOUNT_REACH);
        const pressedId = pressed >= 0 ? orderIds.value[pressed] : undefined;
        if (pressedId !== undefined) runOnJS(pressDestination)(pressedId);
      })
      .onTouchesUp((e, manager) => {
        const touch = e.changedTouches[0];
        if (touch && deckIsTap(touch.x - tapFrom.value.x, touch.y - tapFrom.value.y)) {
          const closing = material ? materialCloseAt(g, count, scroll.value, touch.x, touch.y) : -1;
          const card = deckCardAt(g, count, scroll.value, touch.x, touch.y, anchor, DECK_MOUNT_REACH);
          const closingId = closing >= 0 ? orderIds.value[closing] : undefined;
          const cardId = card >= 0 ? orderIds.value[card] : undefined;
          if (closing >= 0) {
            if (closingId !== undefined) runOnJS(closeCardFromX)(closingId);
          } else if (card >= 0) {
            if (cardId !== undefined && cutsAway && !grid && deckPhase.value === DECK_PHASE.settled && dragIndex.value !== card && takeDeckCardHit()) {
              const lift = deckCardLift();
              const turn = poseTurn.value + 1;
              poseTurn.value = turn;
              deckPhase.value = DECK_PHASE.closing;
              expandedIndex.value = card;
              scaleProgress.value = 0;
              positionProgress.value = 0;
              liftDestination(cardId);
              runOnJS(openPosedCard)(cardId, turn, lift);
            } else if (cardId !== undefined && !deckAwaitsEntrance() && !deckCommandPending()) runOnJS(openCard)(cardId);
          } else if (redesigned || (material && touch.y < bottomRowTop)) runOnJS(dismissKeyboard)();
        }
        manager.fail();
      });
    return Gesture.Race(pan, longPress, tap);
  }, [g, count, anchor, reduceMotion, material, redesigned, grid, bottomRowTop, barBandBottom, panEnabled, longPressEnabled, measuresInteractions]);

  const cardMenuItems = (index: number): MenuItem[] => {
    const tab = tabs.get(order[index] ?? "");
    const closeCard = () => close(index, 0);
    if (!tab) return [{ label: "Close Tab", icon: "xmark", destructive: true, onPress: closeCard }];
    return deckCardMenu(tab, { devices: sendTargetsFor(tab), pinned: isTabPinned(tab), syncEnabled, spaces: redesigned ? spaceMoveTargets(tab) : [], icons: true }, closeCard);
  };

  const ask = (confirmation: Confirmation) => confirmInSheet(confirmation, () => setConfirmation(confirmation));
  const confirmCloseAll = () =>
    ask({
      title: count === 1 ? "Close 1 Tab?" : `Close ${count} Tabs?`,
      message: privateCount ? "Incognito tabs aren’t saved. Other tabs stay in your Archive." : "They’ll stay in your Archive.",
      action: count === 1 ? "Close Tab" : "Close All Tabs",
      run: () => {
        hideArchiveCard();
        haptics.press();
        closeAllFromDeck();
      },
    });
  const confirmLeaveIncognito = () =>
    ask({
      title: `${incognitoWords.closeIncognitoTabs}?`,
      message: "Their pages, cookies and history are cleared.",
      action: incognitoWords.closeIncognitoTabs,
      run: () => {
        haptics.press();
        leaveIncognito();
      },
    });

  const closeNow = (at: number) => {
    const closing = order[at];
    if (closing) remove(closing);
  };
  const latestActions = useRef({ open, close, closeNow, order, showCardMenu });
  useLayoutEffect(() => {
    latestActions.current = { open, close, closeNow, order, showCardMenu };
  });
  const cardActions = useMemo(
    () => ({
      open: (at: number) => latestActions.current.open(at),
      indexOf: (id: string) => latestActions.current.order.indexOf(id),
      close: (at: number) => latestActions.current.close(at, 0),
      closeNow: (at: number) => latestActions.current.closeNow(at),
      menu: (at: number, card: RefObject<ViewInstance | null>) => {
        const id = latestActions.current.order[at];
        if (!id) return;
        const asked = ++cardMenuAsked.current;
        void measureAnchor(card).then((rect) => {
          if (asked !== cardMenuAsked.current) return;
          const now = latestActions.current.order.indexOf(id);
          if (now >= 0 && rect.height > 0) latestActions.current.showCardMenu(now, rect.x, rect.y + rect.height, rect, card);
        });
      },
      openTab: (id: string) => {
        const at = latestActions.current.order.indexOf(id);
        if (at >= 0) latestActions.current.open(at);
      },
      closeTab: (id: string) => {
        const at = latestActions.current.order.indexOf(id);
        if (at >= 0) latestActions.current.closeNow(at);
      },
    }),
    [],
  );
  const crossfade = reduceMotion ? tabGridMotion.crossfadeReduced : tabGridMotion.crossfade;
  const privateLook = redesigned && incognito;
  const [privateBackdrop, setPrivateBackdrop] = useState<DeckPrivateBackdrop>(privateLook ? "instant" : null);
  if (privateLook && privateBackdrop === null) setPrivateBackdrop(shown ? "fade" : "instant");
  if (!privateLook && privateBackdrop !== null && !shown) setPrivateBackdrop(null);
  const glassPrivately = deckGlassPrivately(incognito, side, privateBackdrop);
  const gridTabs = gridAvailable && (grid || gridLayer) ? order.flatMap((id) => {
    const tab = tabs.get(id);
    return tab && !hidden.current.has(id) ? [tab] : [];
  }) : [];
  const plusItems: MenuItem[] = incognito
    ? [
        { label: actionWords.newTab, icon: iconRoles.newTab, onPress: newRegularTab },
        { label: actionWords.newIncognitoTab, icon: "eyes", onPress: newTab },
      ]
    : [
        { label: actionWords.newIncognitoTab, icon: "eyes", onPress: newIncognitoTab },
        ...(canReopen ? [{ label: "Reopen Closed Tab", icon: "arrowUturnBackward" as const, onPress: reopenLastClosed }] : []),
      ];
  if (count)
    plusItems.push("divider", {
      label: incognito ? incognitoWords.closeIncognitoTabs : "Close All Tabs",
      icon: "xmark",
      destructive: true,
      onPress: incognito ? confirmLeaveIncognito : confirmCloseAll,
    });

  return (
    <MenuFloorProvider value={deckBarTop}>
    <IncognitoLook value={privateLook}>
    <GlassPrivacy value={glassPrivately}>
    <Animated.View
      testID="tabDeck"
      style={[StyleSheet.absoluteFill, shown ? null : pulls ? styles.parked : styles.hidden, handOverStyle]}
      pointerEvents={shown ? "auto" : "none"} collapsable={false}
      importantForAccessibility={shown ? "auto" : "no-hide-descendants"}
      animatedProps={deckOwnership}
      accessibilityElementsHidden={!shown}
      onLayout={(event) => {
        const laidOut = event.nativeEvent.layout.height;
        if (laidOut > 0) setDeckHeight(laidOut);
      }}
    >
      {cutsAway ? <UiFrameMark testID="deckLiveMark" markWhenShown="deck-live" style={[uiFrameMarkStyle, liveShown]} /> : null}
      {cutsAway ? <UiFrameMark testID="deckDrawnMark" markWhenShown="deck-drawn" style={[uiFrameMarkStyle, drawnShown]} /> : null}
      {cutsAway ? DECK_HIT_LABELS.map((control) => <DeckHitMark key={control} control={control} />) : null}
      <Animated.View style={[StyleSheet.absoluteFill, backdropStyle]} pointerEvents="none">
        {material ? (
          <MaterialDeckBackdrop incognito={incognito} />
        ) : (
          <>
            <DeckLookBackdropBase />
            <FrostSource name={DECK_FROST} style={StyleSheet.absoluteFill} pointerEvents="none">
              <DeckLookBackdrop baseOutside />
              {redesigned && darkLook ? <View testID="deckDarkDepth" pointerEvents="none" style={[StyleSheet.absoluteFill, { experimental_backgroundImage: linearGradientCss(deckLook.darkDepth, false, 0, 0) }]} /> : null}
              {privateBackdrop ? (
                <MotionView
                  testID="deckIncognitoBackdrop"
                  style={StyleSheet.absoluteFill}
                  pointerEvents="none"
                  from={privateBackdrop === "fade" ? HIDDEN : undefined}
                  to={privateLook ? SHOWN : HIDDEN}
                  motion={crossfade}
                  onMotionEnd={(finished) => {
                    if (finished && !privateLook) setPrivateBackdrop(null);
                  }}
                >
                  <LookBackdrop incognito />
                </MotionView>
              ) : null}
            </FrostSource>
          </>
        )}
      </Animated.View>
      <GlassSource name={DECK_FROST}>
      <Shade shaded={menu !== null || (chromeMenu && !nativeMenus()) || cardMenu !== null || confirmation !== null}>
        <StackLayer available={gridAvailable} grid={grid} motion={crossfade} onFaded={() => setStackLayer(!grid)}>
        <ScrollActions
          style={StyleSheet.absoluteFill}
          pointerEvents="box-none"
          canScrollForward={deckScrollActionTarget(anchor, count, "forward") !== null}
          canScrollBackward={deckScrollActionTarget(anchor, count, "backward") !== null}
          onScrollAction={(direction) => {
            if (pulls && reduceMotion && phase.kind === "closing") return;
            const target = deckScrollActionTarget(focusedIndex(scroll.value, count), count, direction);
            if (target === null) return;
            settleAnchor(target);
            scroll.value = reduceMotion ? withTiming(target, { duration: tabsMotion.fade }) : withSpring(target, tabsMotion.settle);
          }}
        >
          <GestureDetector gesture={deckGesture}>
            <Animated.View testID="deckCards" style={[styles.touch, { height: g.height }, cardsStyle]} collapsable={false}>
              {containedCards(contained, { ids: shownIds, geometry: g, motion }, shownIds.map((id) => {
                const flying = leavingCards.find((card) => card.id === id);
                const tab = flying?.tab ?? tabs.get(id);
                const index = flying ? -1 : order.indexOf(id);
                if (!tab || (!flying && hidden.current.has(id)) || !deckCardMounted(flying ? flying.at : index, anchor) || (grid && !stackLayer)) return null;
                return (
                  <DeckCardView
                    key={id}
                    tab={tab}
                    index={index}
                    geometry={g}
                    motion={motion}
                    onOpen={cardActions.open}
                    onClose={cardActions.close}
                    onCloseNow={cardActions.closeNow}
                    indexOf={cardActions.indexOf}
                    onMenu={nativeMenus() ? undefined : cardActions.menu}
                  />
                );
              }))}
            </Animated.View>
          </GestureDetector>
        </ScrollActions>
        </StackLayer>
        {gridAvailable && (shown || (pulls && grid)) && (grid || gridLayer) ? (
          <MotionView
            testID="tabGridLayer"
            style={StyleSheet.absoluteFill}
            pointerEvents={grid ? "box-none" : "none"}
            collapsable={false}
            accessibilityElementsHidden={!grid}
            importantForAccessibility={grid ? "auto" : "no-hide-descendants"}
            from={gridLayer ? undefined : HIDDEN}
            to={grid ? SHOWN : HIDDEN}
            motion={crossfade}
            onMotionEnd={(finished) => {
              if (finished) setGridLayer(grid);
            }}
          >
            <Animated.View testID="tabGridPull" style={[StyleSheet.absoluteFill, gridPullStyle]} pointerEvents="box-none">
              <Animated.View testID="tabGridSide" style={[StyleSheet.absoluteFill, sideFadeStyle]} pointerEvents="box-none" collapsable={false}>
                <TabGrid tabs={gridTabs} selectedId={heldSelected} geometry={g} reduceMotion={reduceMotion} shown={shown} covering={pulled.covering} onFocusFrame={gridFocused} onOpen={cardActions.openTab} onClose={cardActions.closeTab} />
              </Animated.View>
            </Animated.View>
          </MotionView>
        ) : null}
        {!count && !leavingCards.length && phase.kind === "settled" ? (
          material ? <MaterialDeckEmpty centerY={g.cardCenterY} showsArchive={hasArchive} onArchive={openArchive} searching={needle !== ""} incognito={incognito} /> : <DeckEmpty centerY={g.cardCenterY} showsArchive={hasArchive && !redesigned} onArchive={openArchive} query={needle} incognito={side} />
        ) : null}
        {archiveCard && phase.kind === "settled" && !grid ? <ArchiveIntervalCard edgeY={archiveCardEdgeY(material ? { ...g, barCenterY: g.height - materialBottomRowCenter(insets.bottom) } : g, archiveCardLayout.aboveBarCenter)} /> : null}
        {openingCard && tabs.get(openingCard.id) ? <OpeningCard key={openingCard.id} tab={tabs.get(openingCard.id)!} geometry={g} centerX={openingCard.x} centerY={openingCard.y} growsAtMount={openingCard.path === "coveringCard"} endsSquare={openingCard.path === "coveringCard"} onGrowing={() => openingCardGrowing(openingCard.id)} onLanded={openingCard.path === "coveringCard" ? () => landCoveringCard(openingCard.id) : undefined} /> : null}
        {Platform.OS === "android" && !pulls && !(material && materialBarHosted) && phase.id && (phase.kind === "opening" || (phase.kind === "closing" && openPath.current === "deckCard")) && tabs.get(phase.id) ? <PageBarGhost tab={tabs.get(phase.id)!} positionProgress={positionProgress} /> : null}
        <MotionView testID="deckChromeFade" style={StyleSheet.absoluteFill} pointerEvents="box-none" to={{ opacity: openingCard ? 0 : 1 }} motion={openingCard ? OPENING_CARD_MOTION : CHROME_BACK}>
        {material ? (
          <View testID="materialDeckChrome" style={StyleSheet.absoluteFill} pointerEvents={phase.kind === "settled" ? "box-none" : "none"} collapsable={false} importantForAccessibility={phase.kind === "settled" ? "auto" : "no-hide-descendants"} accessibilityElementsHidden={phase.kind !== "settled"}>
              <MaterialDeckChrome
                shown={shown}
                barBlocked={phase.kind !== "settled" || openingCard !== null || menu !== null || chromeMenu || cardMenu !== null || confirmation !== null || deckSheet !== null || trayOpen}
                safeTop={g.safeTop}
                safeSide={g.safeSide}
                safeBottom={insets.bottom}
                deckHeight={deckHeight}
                incognito={incognito}
                privateCount={privateCount}
                chromeStyle={chromeStyle}
                onQuery={setNeedle}
                onCloseIncognito={confirmLeaveIncognito}
                onCloseAll={allTabs.length > 0 ? confirmCloseAll : undefined}
                menusShown={shown && phase.kind === "settled"}
                onMenu={setChromeMenu}
              />
          </View>
        ) : redesigned ? (
          <Animated.View testID="deckRedesignedChrome" style={glassChrome ? [StyleSheet.absoluteFill, cutsAway ? chromeCutAway : null] : [StyleSheet.absoluteFill, chromeStyle, cutsAway ? chromeCutAway : null]} pointerEvents={phase.kind === "settled" ? "box-none" : "none"} collapsable={false} importantForAccessibility={phase.kind === "settled" ? "auto" : "no-hide-descendants"} animatedProps={chromeOwnership} accessibilityElementsHidden={phase.kind !== "settled"}>
            <ChromeGlassShown progress={chromeProgress} initiallyIn={first.progress >= DECK_CHROME_FROM} hidden={!shown} away={phase.kind === "closing" || openingCard !== null}>
              {(glassShown, barShown, barHanded) => (
                <>
                  <HeldChrome held={chromeGlassHeld} style={heldHeaderStyle}>
                    <DeckHeader
                      moreOpener={moreOpener}
                      spacesOpener={spacesOpener}
                      underlay={chromeGlassHeld}
                      hits={pulls}
                      safeTop={g.safeTop}
                      safeSide={g.safeSide}
                      sideInset={chromeLayout.barSideInset}
                      menusShown={shown && phase.kind === "settled"}
                      onMenu={setChromeMenu}
                      glassShown={chromeGlassHeld ? shown : glassShown}
                      glassShownMs={pulledIn.current || tabSwitchCuts() ? 0 : CHROME_GLASS_MS}
                      glyphFade={glassChrome && !chromeGlassHeld ? chromeOpacity : undefined}
                    />
                  </HeldChrome>
                  <HeldChrome held={chromeGlassHeld} style={heldBarStyle}>
                    <DeckBottomBar
                      searchOpener={searchOpener}
                      hits={pulls}
                      shown={shown}
                      barCenterY={g.barCenterY}
                      deckHeight={deckHeight}
                      width={width}
                      layout={deckBarLayout}
                      incognito={incognito}
                      privateCount={privateCount}
                      onCloseIncognito={confirmLeaveIncognito}
                      onCloseAll={allTabs.length > 0 ? confirmCloseAll : undefined}
                      onQuery={setNeedle}
                      menusShown={shown && phase.kind === "settled"}
                      onMenu={setChromeMenu}
                      glassShown={chromeGlassHeld || barShown}
                      glassShownMs={barHanded || pulledIn.current || tabSwitchCuts() ? 0 : CHROME_GLASS_MS}
                      glyphFade={glassChrome && !chromeGlassHeld ? barGlyphFade : undefined}
                    />
                  </HeldChrome>
                </>
              )}
            </ChromeGlassShown>
          </Animated.View>
        ) : privateCount > 0 ? (
          <Animated.View style={[StyleSheet.absoluteFill, chipStyle]} pointerEvents={phase.kind === "settled" ? "box-none" : "none"} collapsable={false} importantForAccessibility={phase.kind === "settled" ? "auto" : "no-hide-descendants"} accessibilityElementsHidden={phase.kind !== "settled"}>
            <IncognitoChip count={privateCount} top={g.safeTop} onPress={() => setMenu("chip")} />
          </Animated.View>
        ) : null}
        {redesigned || material ? null : (
          <Animated.View
            pointerEvents={phase.kind === "settled" ? "box-none" : "none"} collapsable={false} importantForAccessibility={phase.kind === "settled" ? "auto" : "no-hide-descendants"} accessibilityElementsHidden={phase.kind !== "settled"}
            style={[styles.bar, { top: g.barCenterY - tabsLayout.barPlus.height / 2 - 2, paddingLeft: deckBarSpan.left, paddingRight: deckBarSpan.right }, chromeStyle]}
          >
            <DeckBar
              leading={
                syncEnabled ? { icon: "laptop", label: destinationWords.spaces, onPress: openSpaces } : { icon: "archivebox", label: destinationWords.archive, onPress: openArchive }
              }
              plusLabel={incognito ? actionWords.newIncognitoTab : actionWords.newTab}
              frost={{ source: DECK_FROST, variant: "bar" }}
              covered={trayOpen}
              onPlus={newTab}
              onPlusMenu={() => setMenu("plus")}
              onSettings={() => openSettings()}
            />
          </Animated.View>
        )}
        </MotionView>
      </Shade>
      </GlassSource>
      <DeckLookProbe
        busy={phase.kind !== "settled" || menu !== null || chromeMenu || cardMenu !== null || confirmation !== null || deckSheet !== null || trayOpen || deckSurface !== "deck" || archiveCard}
        touch={probeTouch}
      />
      {menu === "plus" && !redesigned ? (
        <Menu
          items={plusItems}
          place={{ bottom: deckHeight - g.barCenterY + tabsLayout.barPlus.height, left: Math.min(Math.max(barSpanCenter(width, deckBarSpan) - tabsLayout.menuWidth / 2, space.l), width - tabsLayout.menuWidth - space.l), width: tabsLayout.menuWidth }}
          onDismiss={() => setMenu(null)}
        />
      ) : null}
      {menu === "chip" ? (
        <Menu
          items={[{ label: incognitoWords.closeIncognitoTabs, icon: "xmark", destructive: true, onPress: confirmLeaveIncognito }]}
          place={{ top: g.safeTop + tabsLayout.chipHeight + tabsLayout.headerGap * 2, left: (width - tabsLayout.menuWidth) / 2, width: tabsLayout.menuWidth }}
          onDismiss={() => setMenu(null)}
        />
      ) : null}
      {cardMenu && order.includes(cardMenu.id) ? <CardMenuAt items={cardMenuItems(order.indexOf(cardMenu.id))} privately={tabs.get(cardMenu.id)?.isPrivate === true} at={cardMenu} control={cardMenu.control} floor={deckBarTop} screen={{ width, height }} onDismiss={dismissCardMenu} /> : null}
      {confirmation ? <ConfirmSheet confirmation={confirmation} onClose={() => setConfirmation(null)} /> : null}
    </Animated.View>
    </GlassPrivacy>
    </IncognitoLook>
    </MenuFloorProvider>
  );
});

function DeckHitMark({ control }: { control: (typeof DECK_HIT_LABELS)[number] }) {
  const label = `deck-hit:${control}`;
  const shown = useAnimatedStyle(() => ({ opacity: deckHitMark.value === label ? 1 : 0 }));
  return <UiFrameMark testID={`deckHitMark-${control}`} markWhenShown={label} style={[uiFrameMarkStyle, shown]} />;
}

function StackLayer({ available, grid, motion, onFaded, children }: { available: boolean; grid: boolean; motion: MotionCurve; onFaded: () => void; children: ReactNode }) {
  if (!available) return children;
  return (
    <MotionView
      testID="deckStackLayer"
      style={StyleSheet.absoluteFill}
      pointerEvents={grid ? "none" : "box-none"}
      collapsable={false}
      accessibilityElementsHidden={grid}
      importantForAccessibility={grid ? "no-hide-descendants" : "auto"}
      to={grid ? HIDDEN : SHOWN}
      motion={motion}
      onMotionEnd={(finished) => {
        if (finished) onFaded();
      }}
    >
      {children}
    </MotionView>
  );
}

function HeldChrome({ held, style, children }: { held: boolean; style: ComponentProps<typeof Animated.View>["style"]; children: ReactNode }) {
  if (!held) return <>{children}</>;
  return (
    <Animated.View style={[StyleSheet.absoluteFill, style]} pointerEvents="box-none" collapsable={false}>
      {children}
    </Animated.View>
  );
}

function ChromeGlassShown({ progress, initiallyIn, hidden, away, children }: { progress: Reads<number>; initiallyIn: boolean; hidden: boolean; away: boolean; children: (glassShown: boolean, barShown: boolean, barHanded: boolean) => ReactNode }) {
  const [entered, setEntered] = useState(initiallyIn);
  const barHanded = useDeckOwnsBar();
  useAnimatedReaction(
    () => progress.value >= DECK_CHROME_FROM,
    (now, was) => {
      if (now !== was) runOnJS(setEntered)(now);
    },
  );
  const glassShown = entered && !away && (!hidden || barHanded);
  return children(glassShown, glassShown || barHanded, barHanded);
}


const focusTick = () => haptics.tick();
const dismissKeyboard = () => Keyboard.dismiss();
const flickTick = () => haptics.tap();

const DECK_FROST = "deck";
const SHOWN = { opacity: 1 };
const HIDDEN = { opacity: 0 };
const HANDOVER_CAP_MS = 250;
const DRAWN_CAP_MS = 200;
const COVER_LOST_MS = DRAWN_CAP_MS + 300;
const HANDED_OVER_AWAY = 100_000;
const CARD_LANDED = 0.02;
const DECK_SCREEN_CORNER = iPhoneOr(() => DECK.displayCornerRadius, () => screenCornerRadius(DECK.displayCornerRadius));
const CHROME_BACK: MotionCurve = { type: "timing", durationMs: 0 };
const CHROME_GLASS_MS = glassFadeMs;
const PAGE_MOUNT_AFTER_GROWTH_MS = 34;

const criticalSpringLandsMs = (response: number, within: number) => {
  let x = 1;
  for (let step = 0; step < 24; step++) x -= ((1 + x) * Math.exp(-x) - within) / (-x * Math.exp(-x));
  return (x * response * 1000) / (2 * Math.PI);
};
const COVERING_LANDING_CAP_MS = 2 * criticalSpringLandsMs(OPENING_CARD_RESPONSE, CARD_LANDED);

const DECK_RENDER_REACH = 6;
const DECK_GESTURE_REACH = 3;

const DECK_MOUNT_REACH = DECK_RENDER_REACH + DECK_GESTURE_REACH;
const deckCardMounted = (index: number, anchor: number) => Math.abs(index - anchor) <= DECK_MOUNT_REACH;
const deckWindow = (at: number, count: number) => `${Math.max(0, at - DECK_MOUNT_REACH)}:${Math.min(count - 1, at + DECK_MOUNT_REACH)}:${at <= 0}:${at >= count - 1}`;
const BACKDROP_LEAD = 1.4;
const FLY_CLOCK_SPAN_MS = 600_000;
const LEAVE_SLACK_MS = 34;

const styles = StyleSheet.create({
  touch: { position: "absolute", left: 0, right: 0, top: 0 },
  bar: { position: "absolute", left: 0, right: 0 },
  hidden: { display: "none" },
  parked: { transform: [{ translateX: HANDED_OVER_AWAY }] },
});

function CardMenuAt({ items, privately, at, control, floor, screen, onDismiss }: { items: MenuItem[]; privately: boolean; at: { x: number; y: number }; control?: Rect; floor: number; screen: { width: number; height: number }; onDismiss: (chosen?: boolean) => void }) {
  const insets = useSafeAreaInsets();
  const width = useDesign() === "material" ? materialMenuWidth(items) : tabsLayout.menuWidth;
  return (
    <Portal exitMs={menuExitMs(true)}>
      <Menu items={items} placer={pointPlacer(at, screen, insets, width, { floor, control })} privately={privately} dimmed onDismiss={onDismiss} />
    </Portal>
  );
}
