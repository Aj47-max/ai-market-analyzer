import { useEffect, useRef, useState } from "react";
import {
  FlatList,
  Animated,
  Pressable,
  RefreshControl,
  StyleSheet,
  Switch,
  Text,
  View,
  Platform,
} from "react-native";
import { StatusBar } from "expo-status-bar";
import * as Notifications from "expo-notifications";
import { getApiBaseUrl } from "@/constants/oauth";
import MaterialIcons from "@expo/vector-icons/MaterialIcons";

import { ScreenContainer } from "@/components/screen-container";
import {
  ALERT_TYPES,
  DEFAULT_SETTINGS,
  INDIA_MARKET_STATUS_NOTE,
  formatIndianNumber,
  getChartSeries,
  getOptionHighlights,
  getSignalLabel,
  getTrendColor,
  normalizeNotificationPreferences,
  type AlertType,
  type LocalSettings,
  type MarketSnapshot,
  type MarketSymbol,
} from "@/shared/market";
import { getFriendlyDataError } from "@/shared/market-errors";
import { formatMarketTimestamp } from "@/shared/market-display";
import { trpc } from "@/lib/trpc";
import { useAuth } from "@/hooks/use-auth";

type SectionKey = "home" | "chart" | "options" | "signals" | "settings";
type ChartMetric = "price" | "volume" | "vwap" | "ema20" | "ema50" | "rsi" | "macd";

const COLORS = {
  background: "#081116",
  surface: "#101C23",
  surfaceRaised: "#15262E",
  border: "#263A43",
  cyan: "#35D6E8",
  green: "#42D58D",
  amber: "#F5B942",
  red: "#FF6F78",
  text: "#F4F8FA",
  muted: "#8DA4AE",
  blue: "#729BFF",
};

const NAV_ITEMS: { key: SectionKey; label: string; icon: keyof typeof MaterialIcons.glyphMap }[] = [
  { key: "home", label: "Home", icon: "space-dashboard" },
  { key: "chart", label: "Chart", icon: "show-chart" },
  { key: "options", label: "Options", icon: "table-chart" },
  { key: "signals", label: "Signals", icon: "auto-graph" },
  { key: "settings", label: "Settings", icon: "tune" },
];

const SYMBOLS: MarketSymbol[] = ["NIFTY 50", "BANK NIFTY"];
const CHART_METRICS: { key: ChartMetric; label: string }[] = [
  { key: "price", label: "Price" },
  { key: "volume", label: "Volume" },
  { key: "vwap", label: "VWAP" },
  { key: "ema20", label: "EMA 20" },
  { key: "ema50", label: "EMA 50" },
  { key: "rsi", label: "RSI" },
  { key: "macd", label: "MACD" },
];

export default function HomeScreen() {
  const [selectedSymbol, setSelectedSymbol] = useState<MarketSymbol>("NIFTY 50");
  const [activeSection, setActiveSection] = useState<SectionKey>("home");
  const [pickerOpen, setPickerOpen] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [refreshNonce, setRefreshNonce] = useState(0);
  const [settings, setSettings] = useState<LocalSettings>(DEFAULT_SETTINGS);
  const [enabledAlerts, setEnabledAlerts] = useState<AlertType[]>(["Breakout", "BUY signal"]);
  const [liveSnapshot, setLiveSnapshot] = useState<MarketSnapshot | null>(null);
  const [liveError, setLiveError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [lastAttemptAt, setLastAttemptAt] = useState<number | null>(null);
  const [notificationPermission, setNotificationPermission] = useState<"unknown" | "granted" | "denied" | "unsupported">("unknown");
  const [pushToken, setPushToken] = useState<string | null>(null);
  const { isAuthenticated } = useAuth({ autoFetch: true });
  const registerToken = trpc.notifications.registerToken.useMutation();
  const updateNotificationPreferences = trpc.notifications.updatePreferences.useMutation();
  const disableToken = trpc.notifications.disableToken.useMutation();

  useEffect(() => {
    let active = true;
    const loadLiveSnapshot = async () => {
      if (settings.mode === "MOCK") {
        if (active) setIsLoading(false);
        return;
      }
      if (active) {
        setIsLoading(true);
        setLiveError(null);
        setLastAttemptAt(Date.now());
      }
      try {
        const endpoint = settings.mode === "YAHOO" ? "/api/yahoo/snapshot" : "/api/dhan/snapshot";
        const response = await fetch(`${getApiBaseUrl()}${endpoint}?symbol=${encodeURIComponent(selectedSymbol)}`);
        const payload = await response.json() as { data?: MarketSnapshot; error?: string; code?: string };
        if (!response.ok || !payload.data) {
          if (payload.code === "DATA_API_SUBSCRIPTION_REQUIRED") throw new Error("Dhan Data API access is required for live quotes, candles, and option-chain data.");
          throw new Error(payload.error || `${settings.mode === "YAHOO" ? "Yahoo Finance" : "Live Dhan"} data is unavailable`);
        }
        if (active) {
          setLiveSnapshot(payload.data);
          setLiveError(null);
          setIsLoading(false);
        }
      } catch (error) {
        if (active) {
          setLiveSnapshot(null);
          setIsLoading(false);
          setLiveError(getFriendlyDataError(error, settings.mode));
        }
      }
    };
    loadLiveSnapshot();
    const interval = settings.mode !== "MOCK" ? setInterval(loadLiveSnapshot, settings.mode === "YAHOO" ? 60_000 : 15_000) : undefined;
    const EventSourceCtor = (globalThis as typeof globalThis & { EventSource?: new (url: string) => { addEventListener: (type: string, listener: () => void) => void; close: () => void } }).EventSource;
    const stream = settings.mode === "LIVE" && EventSourceCtor ? new EventSourceCtor(`${getApiBaseUrl()}/api/dhan/stream?symbol=${encodeURIComponent(selectedSymbol)}`) : undefined;
    stream?.addEventListener("message", loadLiveSnapshot);
    return () => {
      active = false;
      if (interval) clearInterval(interval);
      stream?.close();
    };
  }, [selectedSymbol, settings.mode, refreshNonce]);

  useEffect(() => {
    if (Platform.OS === "web") {
      setNotificationPermission("unsupported");
      return;
    }
    Notifications.getPermissionsAsync().then((status) => setNotificationPermission(status.granted ? "granted" : "denied")).catch(() => setNotificationPermission("denied"));
  }, []);

  const snapshot = liveSnapshot;
  const displaySnapshot = snapshot || ({ symbol: selectedSymbol } as MarketSnapshot);

  const onRefresh = () => {
    setRefreshing(true);
    setTimeout(() => {
      setRefreshNonce((value) => value + 1);
      setRefreshing(false);
    }, 550);
  };

  const toggleAlert = (alertType: AlertType) => {
    setEnabledAlerts((current) => {
      const next = current.includes(alertType) ? current.filter((item) => item !== alertType) : [...current, alertType];
      if (pushToken && isAuthenticated) {
        const preferences = normalizeNotificationPreferences(Object.fromEntries(ALERT_TYPES.map((type) => [type, next.includes(type)])));
        updateNotificationPreferences.mutate({ token: pushToken, preferences });
      }
      return next;
    });
  };

  const requestNotifications = async () => {
    if (Platform.OS === "web") {
      setNotificationPermission("unsupported");
      return;
    }
    const status = await Notifications.requestPermissionsAsync();
    setNotificationPermission(status.granted ? "granted" : "denied");
    if (!status.granted || !isAuthenticated) return;
    try {
      if (Platform.OS === "android") await Notifications.setNotificationChannelAsync("market-signals", { name: "Market signals", importance: Notifications.AndroidImportance.DEFAULT });
      const token = (await Notifications.getExpoPushTokenAsync()).data;
      setPushToken(token);
      const preferences = normalizeNotificationPreferences(Object.fromEntries(ALERT_TYPES.map((type) => [type, enabledAlerts.includes(type)])));
      await registerToken.mutateAsync({ token, platform: Platform.OS === "ios" ? "ios" : "android", preferences });
    } catch {
      setNotificationPermission("denied");
    }
  };

  return (
    <ScreenContainer edges={["top", "left", "right", "bottom"]} containerClassName="bg-background">
      <StatusBar style="light" />
      <FlatList
        data={[activeSection]}
        keyExtractor={(item) => item}
        renderItem={() => (
          <View style={styles.page}>
            <Header
              activeSection={activeSection}
              snapshot={displaySnapshot}
              dataMode={settings.mode}
              dataError={liveError}
              pickerOpen={pickerOpen}
              setPickerOpen={setPickerOpen}
              onRefresh={onRefresh}
              refreshing={refreshing}
              onSelectSymbol={(symbol) => {
                setSelectedSymbol(symbol);
                setPickerOpen(false);
              }}
            />
            {settings.mode !== "MOCK" && !snapshot && activeSection !== "settings" ? isLoading ? <MarketLoadingState provider={settings.mode} lastAttemptAt={lastAttemptAt} /> : <ConnectionErrorCard message={liveError || "Market data is temporarily unavailable. Please try again."} provider={settings.mode} lastAttemptAt={lastAttemptAt} onRetry={onRefresh} /> : null}
            {snapshot && activeSection === "home" ? <HomeContent snapshot={snapshot} dataMode={settings.mode} onOpen={(section) => setActiveSection(section)} /> : null}
            {snapshot && activeSection === "chart" ? <ChartContent snapshot={snapshot} dataMode={settings.mode} /> : null}
            {snapshot && activeSection === "options" ? <OptionsContent snapshot={snapshot} dataMode={settings.mode} /> : null}
            {snapshot && activeSection === "signals" ? <SignalsContent snapshot={snapshot} /> : null}
            {activeSection === "settings" ? <SettingsContent settings={settings} setSettings={setSettings} enabledAlerts={enabledAlerts} toggleAlert={toggleAlert} notificationPermission={notificationPermission} onRequestNotifications={requestNotifications} onToggleNotifications={(value) => { setSettings({ ...settings, notificationsEnabled: value }); if (value) requestNotifications(); else if (pushToken && isAuthenticated) disableToken.mutate({ token: pushToken }); }} /> : null}
            <View style={{ height: 108 }} />
          </View>
        )}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={COLORS.cyan} />}
        contentContainerStyle={styles.listContent}
        showsVerticalScrollIndicator={false}
      />
      <View style={styles.bottomBar}>
        {NAV_ITEMS.map((item) => {
          const active = activeSection === item.key;
          return (
            <Pressable
              key={item.key}
              accessibilityRole="button"
              accessibilityState={{ selected: active }}
              onPress={() => setActiveSection(item.key)}
              style={({ pressed }) => [styles.navItem, pressed && styles.pressed]}
            >
              <MaterialIcons name={item.icon} size={20} color={active ? COLORS.cyan : COLORS.muted} />
              <Text style={[styles.navLabel, active && styles.navLabelActive]}>{item.label}</Text>
              {active ? <View style={styles.navDot} /> : null}
            </Pressable>
          );
        })}
      </View>
    </ScreenContainer>
  );
}

function Header({
  activeSection,
  snapshot,
  dataMode,
  dataError,
  pickerOpen,
  setPickerOpen,
  onRefresh,
  refreshing,
  onSelectSymbol,
}: {
  activeSection: SectionKey;
  snapshot: MarketSnapshot;
  dataMode: LocalSettings["mode"];
  dataError: string | null;
  pickerOpen: boolean;
  setPickerOpen: (open: boolean) => void;
  onRefresh: () => void;
  refreshing: boolean;
  onSelectSymbol: (symbol: MarketSymbol) => void;
}) {
  return (
    <View style={styles.header}>
      <View style={styles.brandRow}>
        <View style={styles.brandMark}><MaterialIcons name="show-chart" size={19} color={COLORS.background} /></View>
        <View>
          <Text style={styles.eyebrow}>AI MARKET ANALYZER</Text>
          <Text style={styles.headerSubtitle}>Signal desk · Indian indices</Text>
        </View>
        <Pressable onPress={onRefresh} style={({ pressed }) => [styles.refreshButton, pressed && styles.pressed]}>
          <MaterialIcons name="refresh" size={20} color={refreshing ? COLORS.cyan : COLORS.muted} />
        </Pressable>
      </View>
      <View style={styles.titleRow}>
        <View>
          <Text style={styles.pageTitle}>{activeSection === "home" ? "Market pulse" : activeSection[0].toUpperCase() + activeSection.slice(1)}</Text>
          <Text style={styles.pageSubtitle}>{activeSection === "home" ? "Multi-factor analysis before your next move" : "Professional terminal view · local controls"}</Text>
        </View>
        <View style={[styles.demoPill, dataMode !== "MOCK" && styles.livePill, dataMode === "YAHOO" && styles.yahooPill, dataError && styles.errorPill]}><View style={[styles.demoDot, dataMode !== "MOCK" && styles.liveDot, dataMode === "YAHOO" && styles.yahooDot, dataError && styles.errorDot]} /><Text style={[styles.demoText, dataMode !== "MOCK" && styles.liveText, dataMode === "YAHOO" && styles.yahooText, dataError && styles.errorText]}>{dataError ? "DATA CONNECTION ERROR" : dataMode === "LIVE" ? "LIVE DHAN" : "YAHOO DELAYED"}</Text></View>
      </View>
      <Pressable onPress={() => setPickerOpen(!pickerOpen)} style={({ pressed }) => [styles.selector, pressed && styles.pressed]}>
        <View><Text style={styles.selectorLabel}>TRACKING</Text><Text style={styles.selectorValue}>{snapshot.symbol}</Text></View>
        <MaterialIcons name={pickerOpen ? "keyboard-arrow-up" : "keyboard-arrow-down"} size={22} color={COLORS.cyan} />
      </Pressable>
      {pickerOpen ? (
        <View style={styles.pickerCard}>
          {SYMBOLS.map((symbol) => {
              return (
                <Pressable key={symbol} onPress={() => onSelectSymbol(symbol)} style={({ pressed }) => [styles.pickerRow, pressed && styles.pressed]}>
                  <View><Text style={styles.pickerSymbol}>{symbol}</Text><Text style={styles.pickerName}>{dataMode === "LIVE" ? "NSE index · Dhan provider" : "NSE index · Yahoo delayed"}</Text></View>
                </Pressable>
              );
          })}
        </View>
      ) : null}
    </View>
  );
}

function formatAttemptTime(timestamp: number | null) {
  return timestamp ? `Last attempt ${new Date(timestamp).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}` : "Preparing first attempt";
}

function MarketLoadingState({ provider, lastAttemptAt }: { provider: LocalSettings["mode"]; lastAttemptAt: number | null }) {
  const opacity = useRef(new Animated.Value(0.45)).current;
  useEffect(() => {
    const animation = Animated.loop(Animated.sequence([
      Animated.timing(opacity, { toValue: 0.9, duration: 850, useNativeDriver: true }),
      Animated.timing(opacity, { toValue: 0.45, duration: 850, useNativeDriver: true }),
    ]));
    animation.start();
    return () => animation.stop();
  }, [opacity]);
  return <Animated.View style={[styles.loadingWrap, { opacity }]} accessibilityLabel={`Loading ${provider === "YAHOO" ? "Yahoo Finance" : "Dhan"} market data`}><View style={styles.loadingCard}><View style={styles.loadingLineWide} /><View style={styles.loadingLineShort} /><View style={styles.loadingPrice} /><View style={styles.loadingLineMedium} /></View><View style={styles.loadingSection}><View style={styles.loadingLineSection} /><View style={styles.loadingGrid}>{[1, 2, 3, 4, 5, 6].map((item) => <View key={item} style={styles.loadingTile} />)}</View></View><Text style={styles.loadingText}>Fetching {provider === "YAHOO" ? "Yahoo Finance delayed" : "Dhan live"} market data…</Text><Text style={styles.loadingAttempt}>{formatAttemptTime(lastAttemptAt)}</Text></Animated.View>;
}

function ConnectionErrorCard({ message, provider, lastAttemptAt, onRetry }: { message: string; provider: LocalSettings["mode"]; lastAttemptAt: number | null; onRetry: () => void }) {
  return <View style={styles.connectionErrorCard}><View style={styles.connectionErrorIcon}><MaterialIcons name="cloud-off" size={20} color={COLORS.background} /></View><View style={styles.connectionErrorCopy}><Text style={styles.cardKicker}>DATA CONNECTION ERROR</Text><Text style={styles.connectionErrorTitle}>{provider === "YAHOO" ? "Yahoo Finance is unavailable" : "Dhan live data is unavailable"}</Text><Text style={styles.connectionErrorMessage}>{message}</Text><Text style={styles.connectionErrorNote}>No placeholder prices are shown. Your selected provider is still active.</Text><Text style={styles.connectionErrorAttempt}>{formatAttemptTime(lastAttemptAt)}</Text></View><Pressable accessibilityRole="button" accessibilityLabel="Retry market data" onPress={onRetry} style={({ pressed }) => [styles.retryButton, pressed && styles.pressed]}><Text style={styles.retryText}>Retry</Text></Pressable></View>;
}

function HomeContent({ snapshot, dataMode, onOpen }: { snapshot: MarketSnapshot; dataMode: LocalSettings["mode"]; onOpen: (section: SectionKey) => void }) {
  const trendColor = getTrendColor(snapshot.trend);
  const signal = snapshot.signal;
  return (
    <View>
      <View style={styles.priceCard}>
        <View style={styles.priceTopRow}>
          <View><Text style={styles.marketName}>National Stock Exchange</Text><Text style={styles.marketSymbol}>{snapshot.symbol}</Text></View>
          <View style={[styles.directionPill, { borderColor: `${trendColor}66`, backgroundColor: `${trendColor}16` }]}><View style={[styles.directionDot, { backgroundColor: trendColor }]} /><Text style={[styles.directionText, { color: trendColor }]}>{snapshot.trend}</Text></View>
        </View>
        <View style={styles.priceRow}>
          <Text style={styles.price}>{formatIndianNumber(snapshot.price)}</Text>
          <View style={styles.changeBlock}><Text style={[styles.change, snapshot.change < 0 && styles.redText]}>{snapshot.change >= 0 ? "+" : ""}{formatIndianNumber(snapshot.change)}</Text><Text style={[styles.changePercent, snapshot.change < 0 && styles.redText]}>{snapshot.changePercent >= 0 ? "+" : ""}{snapshot.changePercent.toFixed(2)}% today</Text></View>
        </View>
        <View style={styles.statusRow}><View style={styles.openPill}><View style={styles.openDot} /><Text style={styles.openText}>{snapshot.marketStatus}</Text></View><View style={styles.freshnessRow}><MaterialIcons name="schedule" size={12} color={COLORS.cyan} /><Text style={styles.updatedText}>Data as of {formatMarketTimestamp(snapshot.timestamp)}</Text></View></View>
      </View>

      <SectionTitle title="Technical levels" meta="NSE reference map" />
      <View style={styles.levelGrid}>
        <LevelCard label="IMMEDIATE SUPPORT" value={snapshot.levels.immediateSupport} color={COLORS.cyan} />
        <LevelCard label="STRONG SUPPORT" value={snapshot.levels.strongSupport} color={COLORS.blue} />
        <LevelCard label="PIVOT" value={snapshot.levels.pivot} color={COLORS.amber} />
        <LevelCard label="IMMEDIATE RESISTANCE" value={snapshot.levels.immediateResistance} color={COLORS.amber} />
        <LevelCard label="STRONG RESISTANCE" value={snapshot.levels.strongResistance} color={COLORS.red} />
        <LevelCard label="DAY RANGE" value={`${formatIndianNumber(snapshot.levels.dayLow, 0)}–${formatIndianNumber(snapshot.levels.dayHigh, 0)}`} color={COLORS.text} compact />
      </View>

      <View style={styles.signalCard}>
        <View style={styles.signalHeader}><View style={styles.signalIcon}><MaterialIcons name="auto-graph" size={17} color={COLORS.background} /></View><View style={styles.signalHeaderCopy}><Text style={styles.signalEyebrow}>AI DAILY / INTRADAY SIGNAL</Text><Text style={styles.signalCaption}>12-factor weighted engine · no single-indicator trades</Text></View><View style={styles.confidencePill}><Text style={styles.confidenceText}>{signal.confidence}%</Text></View></View>
        <Text style={styles.signalTitle}>{getSignalLabel(signal.signal)}</Text>
        <Text style={styles.signalEntry}>{signal.signal === "WAIT" ? "WAIT · DATA VALIDATION REQUIRED" : `${signal.signal === "BUY_CALL" ? "BUY CALL ABOVE" : "BUY PUT BELOW"} ${formatIndianNumber(signal.entry, 0)}`}</Text>
        <View style={styles.signalDivider} />
        <View style={styles.tradeGrid}><TradeStat label="ENTRY" value={formatIndianNumber(signal.entry, 0)} tone="cyan" /><TradeStat label="STOP LOSS" value={formatIndianNumber(signal.stopLoss, 0)} tone="red" /><TradeStat label="TARGET 1" value={formatIndianNumber(signal.target1, 0)} tone="green" /><TradeStat label="R:R" value={`1:${signal.riskReward}`} tone="amber" /></View>
        <View style={styles.reasonWrap}>{signal.reasons.slice(0, 4).map((reason) => <View key={reason} style={styles.reasonRow}><MaterialIcons name="check-circle" size={14} color={COLORS.green} /><Text style={styles.reasonText}>{reason}</Text></View>)}</View>
        {!signal.validated ? <View style={styles.validationWarning}><MaterialIcons name="warning-amber" size={15} color={COLORS.amber} /><Text style={styles.validationText}>{signal.validationMessages.join(" · ")}</Text></View> : null}
      </View>

      <SectionTitle title="Market breadth" meta="Advancing / declining" />
      <View style={styles.breadthCard}><View style={styles.breadthTrack}><View style={[styles.breadthFill, { width: `${Math.round((snapshot.breadth.advancing / Math.max(snapshot.breadth.advancing + snapshot.breadth.declining, 1)) * 100)}%` }]} /></View><View style={styles.breadthStats}><BreadthStat label="ADVANCING" value={snapshot.breadth.advancing} color={COLORS.green} /><BreadthStat label="DECLINING" value={snapshot.breadth.declining} color={COLORS.red} /><BreadthStat label="UNCHANGED" value={snapshot.breadth.unchanged} color={COLORS.muted} /><BreadthStat label="A/D RATIO" value={snapshot.breadth.advanceDeclineRatio.toFixed(2)} color={COLORS.cyan} /></View></View>

      <View style={styles.quickRow}><QuickAction icon="show-chart" label="Open chart" onPress={() => onOpen("chart")} /><QuickAction icon="table-chart" label="Option chain" onPress={() => onOpen("options")} /><QuickAction icon="notifications-active" label="Signals" onPress={() => onOpen("signals")} /></View>
      <SafetyNotice />
    </View>
  );
}

function ChartContent({ snapshot, dataMode }: { snapshot: MarketSnapshot; dataMode: LocalSettings["mode"] }) {
  const [metric, setMetric] = useState<ChartMetric>("price");
  const values = getChartSeries(snapshot, metric);
  const min = Math.min(...values);
  const max = Math.max(...values);
  const range = Math.max(max - min, 1);
  return (
    <View>
      <View style={styles.chartHero}><View><Text style={styles.cardKicker}>INTERACTIVE MARKET CHART</Text><Text style={styles.chartValue}>{formatIndianNumber(snapshot.price)}</Text><Text style={styles.chartMeta}>NIFTY session · {dataMode === "YAHOO" ? "YAHOO DELAYED" : "LIVE DHAN"}</Text></View><View style={styles.chartTrend}><MaterialIcons name="trending-up" size={19} color={COLORS.green} /><Text style={styles.chartTrendText}>{snapshot.changePercent.toFixed(2)}%</Text></View></View>
      <View style={styles.metricTabs}>{CHART_METRICS.map((item) => <Pressable key={item.key} onPress={() => setMetric(item.key)} style={({ pressed }) => [styles.metricTab, metric === item.key && styles.metricTabActive, pressed && styles.pressed]}><Text style={[styles.metricTabText, metric === item.key && styles.metricTabTextActive]}>{item.label}</Text></Pressable>)}</View>
      <View style={styles.chartCard}><View style={styles.chartLabels}><Text style={styles.chartAxis}>{formatIndianNumber(max, metric === "price" ? 0 : 1)}</Text><Text style={styles.chartAxis}>{formatIndianNumber((max + min) / 2, metric === "price" ? 0 : 1)}</Text><Text style={styles.chartAxis}>{formatIndianNumber(min, metric === "price" ? 0 : 1)}</Text></View><View style={styles.chartBars}>{values.map((value, index) => <View key={`${value}-${index}`} style={styles.chartColumn}><View style={[styles.chartBar, { height: 30 + ((value - min) / range) * 120, backgroundColor: index === values.length - 1 ? COLORS.green : COLORS.cyan }]} /><Text style={styles.chartTime}>{snapshot.candles[index].label}</Text></View>)}</View></View>
      <View style={styles.indicatorGrid}><IndicatorTile label="VWAP" value={formatIndianNumber(snapshot.indicators.vwap, 0)} positive={snapshot.price >= snapshot.indicators.vwap} /><IndicatorTile label="EMA 20" value={formatIndianNumber(snapshot.indicators.ema20, 0)} positive={snapshot.indicators.ema20 >= snapshot.indicators.ema50} /><IndicatorTile label="EMA 50" value={formatIndianNumber(snapshot.indicators.ema50, 0)} positive={snapshot.price >= snapshot.indicators.ema50} /><IndicatorTile label="RSI" value={snapshot.indicators.rsi.toFixed(0)} positive={snapshot.indicators.rsi >= 50} /><IndicatorTile label="MACD" value={snapshot.indicators.macd.toFixed(1)} positive={snapshot.indicators.macd >= 0} /><IndicatorTile label="VOLUME" value={`${snapshot.indicators.volume}%`} positive={snapshot.indicators.volume >= 65} /></View>
      <InfoBanner icon="insights" text="Switch metrics to inspect the same structured session data used by the signal engine." />
      <SafetyNotice />
    </View>
  );
}

function OptionsContent({ snapshot, dataMode }: { snapshot: MarketSnapshot; dataMode: LocalSettings["mode"] }) {
  const highlights = getOptionHighlights(snapshot.optionChain);
  return (
    <View>
      <View style={styles.optionsHeader}><View><Text style={styles.cardKicker}>OPTION CHAIN</Text><Text style={styles.optionsTitle}>{snapshot.symbol} · Active expiry</Text></View><View style={styles.expiryPill}><Text style={styles.expiryText}>{dataMode === "YAHOO" ? "UNAVAILABLE" : "LIVE"}</Text></View></View>
      <View style={styles.highlightGrid}><HighlightTile label="CALL RESISTANCE" value={highlights.callResistance} color={COLORS.red} /><HighlightTile label="PUT SUPPORT" value={highlights.putSupport} color={COLORS.green} /><HighlightTile label="MAX PAIN" value={highlights.maxPain} color={COLORS.amber} /><HighlightTile label="HIGHEST OI" value={highlights.highestCallOi} color={COLORS.cyan} /></View>
      <View style={styles.optionTable}><View style={styles.optionHeaderRow}><Text style={[styles.optionHeaderText, styles.ceColumn]}>CALLS</Text><Text style={styles.optionHeaderText}>STRIKE</Text><Text style={[styles.optionHeaderText, styles.peColumn]}>PUTS</Text></View><View style={styles.optionSubHeader}><Text style={styles.subHeaderText}>LTP · OI · ΔOI</Text><Text style={styles.subHeaderText}>CE / PE</Text><Text style={styles.subHeaderText}>LTP · OI · ΔOI</Text></View>{snapshot.optionChain.map((row) => { const atm = row.strike === snapshot.optionChain[3]?.strike; return <View key={row.strike} style={[styles.optionRow, atm && styles.atmRow]}><View style={styles.optionSide}><Text style={styles.optionNumber}>{row.ceLtp.toFixed(1)}</Text><Text style={styles.optionMuted}>{row.ceOi.toFixed(2)}L · <Text style={row.ceChangeOi >= 0 ? styles.greenText : styles.redText}>{row.ceChangeOi >= 0 ? "+" : ""}{row.ceChangeOi.toFixed(2)}</Text></Text></View><Text style={[styles.strikeText, atm && styles.atmText]}>{formatIndianNumber(row.strike, 0)}</Text><View style={[styles.optionSide, styles.optionSideRight]}><Text style={styles.optionNumber}>{row.peLtp.toFixed(1)}</Text><Text style={styles.optionMuted}>{row.peOi.toFixed(2)}L · <Text style={row.peChangeOi >= 0 ? styles.greenText : styles.redText}>{row.peChangeOi >= 0 ? "+" : ""}{row.peChangeOi.toFixed(2)}</Text></Text></View></View>; })}</View>
      <View style={styles.optionFootnote}><MaterialIcons name="info-outline" size={16} color={COLORS.cyan} /><Text style={styles.infoText}>Rows show LTP, open interest, change in OI, and volume from the selected provider. LIVE mode uses the server-side Dhan option-chain response.</Text></View>
      <SafetyNotice />
    </View>
  );
}

function SignalsContent({ snapshot }: { snapshot: MarketSnapshot }) {
  const signal = snapshot.signal;
  return (
    <View>
      <View style={styles.signalOverview}><View><Text style={styles.cardKicker}>SIGNAL ENGINE</Text><Text style={styles.signalOverviewTitle}>Weighted confidence</Text></View><Text style={styles.scoreText}>{signal.confidence}<Text style={styles.scoreSuffix}>/100</Text></Text></View>
      <View style={styles.scoreBar}><View style={[styles.scoreFill, { width: `${signal.confidence}%`, backgroundColor: getTrendColor(signal.trend) }]} /></View>
      <View style={styles.bandRow}><Text style={styles.bandLabel}>{signal.band} band · {getSignalLabel(signal.signal)}</Text><Text style={styles.bandMeta}>{signal.validated ? "Validated" : "WAIT / DATA UNAVAILABLE"}</Text></View>
      <View style={styles.factorCard}><SectionTitle title="Factor scorecard" meta="Weighted model inputs" />{Object.entries(signal.scoreBreakdown).map(([label, value]) => <View key={label} style={styles.factorRow}><Text style={styles.factorLabel}>{label}</Text><View style={styles.factorTrack}><View style={[styles.factorFill, { width: `${value}%`, backgroundColor: value >= 65 ? COLORS.green : value >= 50 ? COLORS.amber : COLORS.red }]} /></View><Text style={styles.factorValue}>{value}</Text></View>)}</View>
      <View style={styles.reasonCard}><Text style={styles.cardKicker}>WHY THIS SIGNAL</Text>{signal.reasons.map((reason) => <View key={reason} style={styles.reasonRow}><MaterialIcons name="check-circle-outline" size={15} color={COLORS.green} /><Text style={styles.reasonText}>{reason}</Text></View>)}<Text style={styles.signalMethod}>The engine combines price action, support/resistance, VWAP, EMA 20/50, RSI, MACD, volume, OI, PCR, breadth, previous-day levels, and intraday trend. It never forces a trade below the configured confidence threshold.</Text></View>
      <View style={styles.alertCard}><View style={styles.alertTitleRow}><MaterialIcons name="notifications-active" size={18} color={COLORS.amber} /><Text style={styles.alertTitle}>Alert coverage</Text></View><Text style={styles.alertDescription}>Configure local notifications for breakout, breakdown, BUY/SELL, stop loss, and target events from Settings.</Text></View>
      <SafetyNotice />
    </View>
  );
}

function SettingsContent({ settings, setSettings, enabledAlerts, toggleAlert, notificationPermission, onRequestNotifications, onToggleNotifications }: { settings: LocalSettings; setSettings: (settings: LocalSettings) => void; enabledAlerts: AlertType[]; toggleAlert: (alert: AlertType) => void; notificationPermission: "unknown" | "granted" | "denied" | "unsupported"; onRequestNotifications: () => void; onToggleNotifications: (value: boolean) => void }) {
  return (
    <View>
      <View style={styles.settingsHero}><View style={styles.settingsIcon}><MaterialIcons name="tune" size={21} color={COLORS.background} /></View><View style={{ flex: 1 }}><Text style={styles.cardKicker}>RISK CONTROLS</Text><Text style={styles.settingsTitle}>Keep the engine accountable</Text></View></View>
      <SettingCard title="Data provider" subtitle="Yahoo Finance is the active market-data source. Dhan remains available separately when its Data API subscription is enabled."><View style={styles.modeRow}><ModeButton label="YAHOO / DELAYED" active={settings.mode === "YAHOO"} onPress={() => setSettings({ ...settings, mode: "YAHOO" })} /><ModeButton label="LIVE / DHAN" active={settings.mode === "LIVE"} onPress={() => setSettings({ ...settings, mode: "LIVE" })} /></View><InfoBanner icon="lock-outline" text={settings.mode === "LIVE" ? "LIVE mode uses server-side DHAN_CLIENT_ID and DHAN_ACCESS_TOKEN." : "Yahoo Finance chart data is delayed and does not provide option-chain or breadth confirmation."} /></SettingCard>
      <SettingCard title="Risk per trade" subtitle="Used by the decision-support layer, not a trade executor."><Stepper value={`${settings.riskPerTrade}%`} onMinus={() => setSettings({ ...settings, riskPerTrade: Math.max(0.25, settings.riskPerTrade - 0.25) })} onPlus={() => setSettings({ ...settings, riskPerTrade: Math.min(5, settings.riskPerTrade + 0.25) })} /></SettingCard>
      <SettingCard title="Maximum trades per day" subtitle="A guardrail for review discipline."><Stepper value={`${settings.maximumTradesPerDay}`} onMinus={() => setSettings({ ...settings, maximumTradesPerDay: Math.max(1, settings.maximumTradesPerDay - 1) })} onPlus={() => setSettings({ ...settings, maximumTradesPerDay: Math.min(10, settings.maximumTradesPerDay + 1) })} /></SettingCard>
      <SettingCard title="Minimum confidence" subtitle="Signals below this score become WAIT."><Stepper value={`${settings.minimumConfidence}`} onMinus={() => setSettings({ ...settings, minimumConfidence: Math.max(50, settings.minimumConfidence - 5) })} onPlus={() => setSettings({ ...settings, minimumConfidence: Math.min(90, settings.minimumConfidence + 5) })} /></SettingCard>
      <SettingCard title="Minimum risk / reward" subtitle="Validation gate before a BUY/SELL signal appears."><Stepper value={`1:${settings.minimumRiskReward.toFixed(1)}`} onMinus={() => setSettings({ ...settings, minimumRiskReward: Math.max(1, settings.minimumRiskReward - 0.1) })} onPlus={() => setSettings({ ...settings, minimumRiskReward: Math.min(4, settings.minimumRiskReward + 0.1) })} /></SettingCard>
      <View style={styles.notificationCard}><View style={styles.notificationTop}><View><Text style={styles.cardTitle}>Notifications</Text><Text style={styles.cardSubtitle}>Local alert preferences</Text></View><Switch value={settings.notificationsEnabled} onValueChange={onToggleNotifications} trackColor={{ false: COLORS.border, true: "#1D6C67" }} thumbColor={settings.notificationsEnabled ? COLORS.cyan : COLORS.muted} /></View><Text style={styles.notificationStatus}>{notificationPermission === "granted" ? "Permission granted · device token ready for registration" : notificationPermission === "unsupported" ? "Web preview does not support native push registration" : notificationPermission === "denied" ? "Permission denied · enable notifications in device settings" : "Permission not requested"}</Text><View style={styles.alertGrid}>{ALERT_TYPES.map((alert) => <Pressable key={alert} onPress={() => toggleAlert(alert)} style={({ pressed }) => [styles.alertToggle, enabledAlerts.includes(alert) && styles.alertToggleActive, pressed && styles.pressed]}><MaterialIcons name={enabledAlerts.includes(alert) ? "check" : "add"} size={14} color={enabledAlerts.includes(alert) ? COLORS.background : COLORS.muted} /><Text style={[styles.alertToggleText, enabledAlerts.includes(alert) && styles.alertToggleTextActive]}>{alert}</Text></Pressable>)}</View><Pressable onPress={onRequestNotifications} style={({ pressed }) => [styles.permissionButton, pressed && styles.pressed]}><MaterialIcons name="notifications-active" size={15} color={COLORS.cyan} /><Text style={styles.permissionButtonText}>{notificationPermission === "granted" ? "Refresh device registration" : "Enable device notifications"}</Text></Pressable></View>
      <InfoBanner icon="schedule" text={INDIA_MARKET_STATUS_NOTE} />
      <SafetyNotice />
    </View>
  );
}

function SectionTitle({ title, meta }: { title: string; meta: string }) { return <View style={styles.sectionHeading}><Text style={styles.sectionTitle}>{title}</Text><Text style={styles.sectionMeta}>{meta}</Text></View>; }
function LevelCard({ label, value, color, compact = false }: { label: string; value: number | string; color: string; compact?: boolean }) { return <View style={styles.levelCard}><Text style={styles.levelLabel}>{label}</Text><Text style={[styles.levelValue, { color }, compact && styles.compactValue]}>{typeof value === "number" ? formatIndianNumber(value, 0) : value}</Text></View>; }
function TradeStat({ label, value, tone }: { label: string; value: string; tone: "red" | "cyan" | "green" | "amber" }) { return <View style={styles.tradeStat}><Text style={styles.tradeLabel}>{label}</Text><Text style={[styles.tradeValue, tone === "red" ? styles.redText : tone === "green" ? styles.greenText : tone === "amber" ? styles.amberText : styles.cyanText]}>{value}</Text></View>; }
function BreadthStat({ label, value, color }: { label: string; value: number | string; color: string }) { return <View><Text style={[styles.breadthValue, { color }]}>{value}</Text><Text style={styles.breadthLabel}>{label}</Text></View>; }
function QuickAction({ icon, label, onPress }: { icon: keyof typeof MaterialIcons.glyphMap; label: string; onPress: () => void }) { return <Pressable onPress={onPress} style={({ pressed }) => [styles.quickAction, pressed && styles.pressed]}><MaterialIcons name={icon} size={18} color={COLORS.cyan} /><Text style={styles.quickLabel}>{label}</Text></Pressable>; }
function IndicatorTile({ label, value, positive }: { label: string; value: string; positive: boolean }) { return <View style={styles.indicatorTile}><Text style={styles.indicatorLabel}>{label}</Text><Text style={[styles.indicatorValue, { color: positive ? COLORS.green : COLORS.red }]}>{value}</Text><View style={[styles.indicatorDot, { backgroundColor: positive ? COLORS.green : COLORS.red }]} /></View>; }
function HighlightTile({ label, value, color }: { label: string; value: number; color: string }) { return <View style={styles.highlightTile}><Text style={styles.highlightLabel}>{label}</Text><Text style={[styles.highlightValue, { color }]}>{formatIndianNumber(value, 0)}</Text></View>; }
function SettingCard({ title, subtitle, children }: { title: string; subtitle: string; children: React.ReactNode }) { return <View style={styles.settingCard}><Text style={styles.cardTitle}>{title}</Text><Text style={styles.cardSubtitle}>{subtitle}</Text>{children}</View>; }
function Stepper({ value, onMinus, onPlus }: { value: string; onMinus: () => void; onPlus: () => void }) { return <View style={styles.stepper}><Pressable onPress={onMinus} style={({ pressed }) => [styles.stepButton, pressed && styles.pressed]}><MaterialIcons name="remove" size={18} color={COLORS.cyan} /></Pressable><Text style={styles.stepValue}>{value}</Text><Pressable onPress={onPlus} style={({ pressed }) => [styles.stepButton, pressed && styles.pressed]}><MaterialIcons name="add" size={18} color={COLORS.cyan} /></Pressable></View>; }
function ModeButton({ label, active, onPress }: { label: string; active: boolean; onPress: () => void }) { return <Pressable onPress={onPress} style={({ pressed }) => [styles.modeButton, active && styles.modeButtonActive, pressed && styles.pressed]}><Text style={[styles.modeButtonText, active && styles.modeButtonTextActive]}>{label}</Text></Pressable>; }
function InfoBanner({ icon, text }: { icon: keyof typeof MaterialIcons.glyphMap; text: string }) { return <View style={styles.infoBanner}><MaterialIcons name={icon} size={16} color={COLORS.cyan} /><Text style={styles.infoText}>{text}</Text></View>; }
function SafetyNotice() { return <View style={styles.safetyNotice}><MaterialIcons name="gpp-maybe" size={16} color={COLORS.amber} /><Text style={styles.safetyText}>Trading involves risk. AI signals are informational and are not guaranteed.</Text></View>; }

const styles = StyleSheet.create({
  listContent: { paddingHorizontal: 16, paddingBottom: 12 },
  page: { width: "100%" },
  header: { paddingTop: 8, paddingBottom: 17 },
  brandRow: { flexDirection: "row", alignItems: "center", gap: 10 },
  brandMark: { width: 34, height: 34, borderRadius: 11, backgroundColor: COLORS.cyan, alignItems: "center", justifyContent: "center" },
  eyebrow: { color: COLORS.text, fontSize: 12, fontWeight: "800", letterSpacing: 1.2 },
  headerSubtitle: { color: COLORS.muted, fontSize: 11, marginTop: 2 },
  refreshButton: { marginLeft: "auto", width: 38, height: 38, borderRadius: 14, borderWidth: 1, borderColor: COLORS.border, alignItems: "center", justifyContent: "center" },
  titleRow: { flexDirection: "row", alignItems: "flex-end", justifyContent: "space-between", marginTop: 24 },
  pageTitle: { color: COLORS.text, fontSize: 28, fontWeight: "800", letterSpacing: -0.7 },
  pageSubtitle: { color: COLORS.muted, fontSize: 12, marginTop: 5 },
  demoPill: { flexDirection: "row", alignItems: "center", gap: 6, borderWidth: 1, borderColor: "#6A5223", backgroundColor: "#2D2412", paddingHorizontal: 9, paddingVertical: 6, borderRadius: 999 },
  demoDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: COLORS.amber },
  demoText: { color: COLORS.amber, fontSize: 9, fontWeight: "900", letterSpacing: 0.7 },
  livePill: { borderColor: "#245F43", backgroundColor: "#11281F" },
  liveDot: { backgroundColor: COLORS.green },
  liveText: { color: COLORS.green },
  yahooPill: { borderColor: "#6A5223", backgroundColor: "#2D2412" },
  yahooDot: { backgroundColor: COLORS.amber },
  yahooText: { color: COLORS.amber },
  errorPill: { borderColor: "#71343A", backgroundColor: "#351A1E" },
  errorDot: { backgroundColor: COLORS.red },
  errorText: { color: COLORS.red },
  selector: { marginTop: 17, backgroundColor: COLORS.surface, borderWidth: 1, borderColor: COLORS.border, borderRadius: 16, padding: 14, flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  selectorLabel: { color: COLORS.muted, fontSize: 10, fontWeight: "800", letterSpacing: 1.1 },
  selectorValue: { color: COLORS.text, fontSize: 18, fontWeight: "800", marginTop: 3 },
  pickerCard: { backgroundColor: COLORS.surfaceRaised, borderWidth: 1, borderColor: COLORS.border, borderRadius: 16, overflow: "hidden", marginTop: 8 },
  pickerRow: { paddingHorizontal: 14, paddingVertical: 13, flexDirection: "row", alignItems: "center", justifyContent: "space-between", borderBottomColor: COLORS.border, borderBottomWidth: 1 },
  pickerSymbol: { color: COLORS.text, fontSize: 14, fontWeight: "800" },
  pickerName: { color: COLORS.muted, fontSize: 10, marginTop: 3 },
  pickerPrice: { color: COLORS.cyan, fontSize: 13, fontWeight: "800" },
  connectionErrorCard: { backgroundColor: "#21191D", borderWidth: 1, borderColor: "#71343A", borderRadius: 20, padding: 16, flexDirection: "row", alignItems: "flex-start", gap: 11 },
  connectionErrorIcon: { width: 34, height: 34, borderRadius: 11, backgroundColor: COLORS.red, alignItems: "center", justifyContent: "center" },
  connectionErrorCopy: { flex: 1 },
  connectionErrorTitle: { color: COLORS.text, fontSize: 15, fontWeight: "800", marginTop: 5 },
  connectionErrorMessage: { color: "#F3B3B7", fontSize: 10, lineHeight: 15, marginTop: 6 },
  connectionErrorNote: { color: COLORS.muted, fontSize: 9, lineHeight: 13, marginTop: 6 },
  retryButton: { borderWidth: 1, borderColor: COLORS.red, borderRadius: 9, paddingHorizontal: 10, paddingVertical: 7 },
  retryText: { color: COLORS.red, fontSize: 10, fontWeight: "800" },
  loadingWrap: { gap: 14 },
  loadingCard: { backgroundColor: COLORS.surface, borderRadius: 22, borderWidth: 1, borderColor: COLORS.border, padding: 17, minHeight: 172 },
  loadingLineWide: { width: "42%", height: 10, borderRadius: 5, backgroundColor: COLORS.surfaceRaised },
  loadingLineShort: { width: "26%", height: 8, borderRadius: 4, backgroundColor: COLORS.surfaceRaised, marginTop: 12 },
  loadingPrice: { width: "54%", height: 35, borderRadius: 8, backgroundColor: COLORS.surfaceRaised, marginTop: 21 },
  loadingLineMedium: { width: "35%", height: 8, borderRadius: 4, backgroundColor: COLORS.surfaceRaised, marginTop: 16 },
  loadingSection: { gap: 12 },
  loadingLineSection: { width: "32%", height: 14, borderRadius: 7, backgroundColor: COLORS.surfaceRaised },
  loadingGrid: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
  loadingTile: { width: "31%", minWidth: 90, height: 68, borderRadius: 14, backgroundColor: COLORS.surface },
  loadingText: { color: COLORS.muted, fontSize: 11, textAlign: "center", marginTop: 2 },
  loadingAttempt: { color: COLORS.muted, fontSize: 9, textAlign: "center", marginTop: -8 },
  connectionErrorAttempt: { color: COLORS.muted, fontSize: 9, marginTop: 5 },
  priceCard: { backgroundColor: COLORS.surface, borderRadius: 22, borderWidth: 1, borderColor: COLORS.border, padding: 17 },
  priceTopRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "flex-start" },
  marketName: { color: COLORS.muted, fontSize: 12 },
  marketSymbol: { color: COLORS.text, fontSize: 18, fontWeight: "800", marginTop: 3 },
  directionPill: { flexDirection: "row", alignItems: "center", gap: 6, borderWidth: 1, borderRadius: 999, paddingHorizontal: 9, paddingVertical: 6 },
  directionDot: { width: 7, height: 7, borderRadius: 4 },
  directionText: { fontSize: 10, fontWeight: "800", letterSpacing: 0.6 },
  priceRow: { flexDirection: "row", alignItems: "flex-end", marginTop: 19 },
  price: { color: COLORS.text, fontSize: 36, fontWeight: "800", letterSpacing: -1.1 },
  changeBlock: { marginLeft: 11, marginBottom: 5 },
  change: { color: COLORS.green, fontSize: 13, fontWeight: "800" },
  changePercent: { color: COLORS.green, fontSize: 11, marginTop: 2 },
  statusRow: { flexDirection: "row", alignItems: "center", marginTop: 15 },
  openPill: { flexDirection: "row", alignItems: "center", gap: 6, backgroundColor: "#11281F", borderWidth: 1, borderColor: "#245F43", borderRadius: 999, paddingHorizontal: 8, paddingVertical: 5 },
  openDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: COLORS.green },
  openText: { color: COLORS.green, fontSize: 10, fontWeight: "900" },
  freshnessRow: { flexDirection: "row", alignItems: "center", gap: 4, marginLeft: 9, flexShrink: 1 },
  updatedText: { color: COLORS.muted, fontSize: 10, flexShrink: 1 },
  sectionHeading: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginTop: 23, marginBottom: 10 },
  sectionTitle: { color: COLORS.text, fontSize: 16, fontWeight: "800" },
  sectionMeta: { color: COLORS.muted, fontSize: 10 },
  levelGrid: { flexDirection: "row", flexWrap: "wrap", gap: 9 },
  levelCard: { width: "31.8%", minHeight: 77, backgroundColor: COLORS.surface, borderRadius: 15, borderWidth: 1, borderColor: COLORS.border, padding: 11 },
  levelLabel: { color: COLORS.muted, fontSize: 8, fontWeight: "900", letterSpacing: 0.5, lineHeight: 11 },
  levelValue: { fontSize: 16, fontWeight: "800", marginTop: 10 },
  compactValue: { fontSize: 13, marginTop: 12 },
  signalCard: { backgroundColor: COLORS.surfaceRaised, borderWidth: 1, borderColor: "#2A4B52", borderRadius: 22, padding: 16, marginTop: 13 },
  signalHeader: { flexDirection: "row", alignItems: "center" },
  signalIcon: { width: 32, height: 32, borderRadius: 11, backgroundColor: COLORS.cyan, alignItems: "center", justifyContent: "center" },
  signalHeaderCopy: { marginLeft: 9, flex: 1 },
  signalEyebrow: { color: COLORS.cyan, fontSize: 10, fontWeight: "900", letterSpacing: 1.0 },
  signalCaption: { color: COLORS.muted, fontSize: 9, marginTop: 3 },
  confidencePill: { backgroundColor: "#163B35", borderRadius: 8, paddingHorizontal: 8, paddingVertical: 5 },
  confidenceText: { color: COLORS.green, fontSize: 11, fontWeight: "900" },
  signalTitle: { color: COLORS.text, fontSize: 24, fontWeight: "800", marginTop: 18 },
  signalEntry: { color: COLORS.cyan, fontSize: 13, fontWeight: "800", marginTop: 5 },
  signalDivider: { height: 1, backgroundColor: COLORS.border, marginTop: 16, marginBottom: 13 },
  tradeGrid: { flexDirection: "row", justifyContent: "space-between" },
  tradeStat: { flex: 1 },
  tradeLabel: { color: COLORS.muted, fontSize: 8, fontWeight: "800", letterSpacing: 0.6 },
  tradeValue: { fontSize: 14, fontWeight: "800", marginTop: 6 },
  redText: { color: COLORS.red },
  cyanText: { color: COLORS.cyan },
  greenText: { color: COLORS.green },
  amberText: { color: COLORS.amber },
  reasonWrap: { marginTop: 15, gap: 7 },
  reasonRow: { flexDirection: "row", alignItems: "center", gap: 7 },
  reasonText: { color: COLORS.muted, fontSize: 11, flex: 1 },
  validationWarning: { flexDirection: "row", gap: 7, alignItems: "center", backgroundColor: "#332813", borderRadius: 10, padding: 10, marginTop: 14 },
  validationText: { flex: 1, color: COLORS.amber, fontSize: 10, lineHeight: 15 },
  breadthCard: { backgroundColor: COLORS.surface, borderWidth: 1, borderColor: COLORS.border, borderRadius: 18, padding: 15 },
  breadthTrack: { height: 8, borderRadius: 4, backgroundColor: "#38262D", overflow: "hidden" },
  breadthFill: { height: "100%", backgroundColor: COLORS.green, borderRadius: 4 },
  breadthStats: { flexDirection: "row", justifyContent: "space-between", marginTop: 14 },
  breadthValue: { fontSize: 17, fontWeight: "800" },
  breadthLabel: { color: COLORS.muted, fontSize: 8, marginTop: 4, fontWeight: "800" },
  quickRow: { flexDirection: "row", gap: 8, marginTop: 14 },
  quickAction: { flex: 1, backgroundColor: COLORS.surface, borderWidth: 1, borderColor: COLORS.border, borderRadius: 13, paddingVertical: 12, alignItems: "center", gap: 6 },
  quickLabel: { color: COLORS.text, fontSize: 10, fontWeight: "700" },
  safetyNotice: { flexDirection: "row", alignItems: "center", gap: 8, backgroundColor: "#292212", borderWidth: 1, borderColor: "#55431B", borderRadius: 13, padding: 11, marginTop: 14 },
  safetyText: { flex: 1, color: "#D9C38C", fontSize: 10, lineHeight: 15 },
  chartHero: { backgroundColor: COLORS.surface, borderRadius: 20, borderWidth: 1, borderColor: COLORS.border, padding: 17, flexDirection: "row", justifyContent: "space-between" },
  cardKicker: { color: COLORS.cyan, fontSize: 10, fontWeight: "900", letterSpacing: 1.0 },
  chartValue: { color: COLORS.text, fontSize: 29, fontWeight: "800", marginTop: 10 },
  chartMeta: { color: COLORS.muted, fontSize: 10, marginTop: 4 },
  chartTrend: { alignItems: "flex-end", justifyContent: "center" },
  chartTrendText: { color: COLORS.green, fontSize: 14, fontWeight: "800", marginTop: 4 },
  metricTabs: { flexDirection: "row", flexWrap: "wrap", gap: 7, marginVertical: 13 },
  metricTab: { borderRadius: 999, borderWidth: 1, borderColor: COLORS.border, paddingHorizontal: 11, paddingVertical: 7, backgroundColor: COLORS.surface },
  metricTabActive: { borderColor: COLORS.cyan, backgroundColor: "#12363D" },
  metricTabText: { color: COLORS.muted, fontSize: 10, fontWeight: "700" },
  metricTabTextActive: { color: COLORS.cyan },
  chartCard: { backgroundColor: COLORS.surface, borderRadius: 20, borderWidth: 1, borderColor: COLORS.border, padding: 14, flexDirection: "row", minHeight: 224 },
  chartLabels: { justifyContent: "space-between", paddingVertical: 6, width: 37 },
  chartAxis: { color: COLORS.muted, fontSize: 8 },
  chartBars: { flex: 1, flexDirection: "row", alignItems: "flex-end", justifyContent: "space-around", gap: 3, borderLeftWidth: 1, borderBottomWidth: 1, borderColor: COLORS.border, paddingLeft: 7, paddingBottom: 6 },
  chartColumn: { flex: 1, alignItems: "center", justifyContent: "flex-end", height: 196 },
  chartBar: { width: "56%", minHeight: 8, borderRadius: 4 },
  chartTime: { color: COLORS.muted, fontSize: 7, marginTop: 6, transform: [{ rotate: "-50deg" }] },
  indicatorGrid: { flexDirection: "row", flexWrap: "wrap", gap: 9, marginTop: 13 },
  indicatorTile: { width: "31.8%", backgroundColor: COLORS.surface, borderWidth: 1, borderColor: COLORS.border, borderRadius: 13, padding: 11 },
  indicatorLabel: { color: COLORS.muted, fontSize: 9, fontWeight: "800" },
  indicatorValue: { fontSize: 15, fontWeight: "800", marginTop: 7 },
  indicatorDot: { width: 5, height: 5, borderRadius: 3, marginTop: 8 },
  infoBanner: { flexDirection: "row", alignItems: "center", gap: 8, backgroundColor: "#10242A", borderRadius: 13, padding: 11, marginTop: 13 },
  infoText: { flex: 1, color: COLORS.muted, fontSize: 10, lineHeight: 15 },
  optionsHeader: { backgroundColor: COLORS.surface, borderWidth: 1, borderColor: COLORS.border, borderRadius: 18, padding: 16, flexDirection: "row", justifyContent: "space-between" },
  optionsTitle: { color: COLORS.text, fontSize: 17, fontWeight: "800", marginTop: 7 },
  expiryPill: { backgroundColor: "#332813", borderRadius: 8, paddingHorizontal: 8, paddingVertical: 6, height: 28 },
  expiryText: { color: COLORS.amber, fontSize: 9, fontWeight: "900" },
  highlightGrid: { flexDirection: "row", flexWrap: "wrap", gap: 9, marginTop: 12 },
  highlightTile: { width: "48.4%", backgroundColor: COLORS.surface, borderWidth: 1, borderColor: COLORS.border, borderRadius: 14, padding: 12 },
  highlightLabel: { color: COLORS.muted, fontSize: 8, fontWeight: "900" },
  highlightValue: { fontSize: 16, fontWeight: "800", marginTop: 8 },
  optionTable: { backgroundColor: COLORS.surface, borderWidth: 1, borderColor: COLORS.border, borderRadius: 18, overflow: "hidden", marginTop: 12 },
  optionHeaderRow: { backgroundColor: COLORS.surfaceRaised, paddingHorizontal: 12, paddingVertical: 10, flexDirection: "row", justifyContent: "space-between" },
  optionHeaderText: { color: COLORS.cyan, fontSize: 9, fontWeight: "900", width: "33%", textAlign: "center" },
  ceColumn: { textAlign: "left" },
  peColumn: { textAlign: "right" },
  optionSubHeader: { flexDirection: "row", justifyContent: "space-between", paddingHorizontal: 12, paddingVertical: 8, borderBottomWidth: 1, borderColor: COLORS.border },
  subHeaderText: { color: COLORS.muted, fontSize: 7, width: "33%", textAlign: "center" },
  optionRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 12, paddingVertical: 11, borderBottomWidth: 1, borderColor: COLORS.border },
  atmRow: { backgroundColor: "#12343A" },
  optionSide: { width: "33%" },
  optionSideRight: { alignItems: "flex-end" },
  optionNumber: { color: COLORS.text, fontSize: 12, fontWeight: "800" },
  optionMuted: { color: COLORS.muted, fontSize: 8, marginTop: 4 },
  strikeText: { color: COLORS.muted, fontSize: 11, fontWeight: "800", width: "24%", textAlign: "center" },
  atmText: { color: COLORS.cyan },
  optionFootnote: { flexDirection: "row", alignItems: "flex-start", gap: 8, backgroundColor: "#10242A", borderRadius: 13, padding: 11, marginTop: 13 },
  signalOverview: { backgroundColor: COLORS.surface, borderWidth: 1, borderColor: COLORS.border, borderRadius: 19, padding: 16, flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  signalOverviewTitle: { color: COLORS.text, fontSize: 18, fontWeight: "800", marginTop: 7 },
  scoreText: { color: COLORS.green, fontSize: 30, fontWeight: "900" },
  scoreSuffix: { color: COLORS.muted, fontSize: 12, fontWeight: "700" },
  scoreBar: { height: 9, backgroundColor: COLORS.border, borderRadius: 5, marginTop: 12, overflow: "hidden" },
  scoreFill: { height: "100%", borderRadius: 5 },
  bandRow: { flexDirection: "row", justifyContent: "space-between", marginTop: 9 },
  bandLabel: { color: COLORS.text, fontSize: 11, fontWeight: "800" },
  bandMeta: { color: COLORS.green, fontSize: 10, fontWeight: "800" },
  factorCard: { backgroundColor: COLORS.surface, borderWidth: 1, borderColor: COLORS.border, borderRadius: 18, padding: 14, marginTop: 13 },
  factorRow: { flexDirection: "row", alignItems: "center", marginTop: 11 },
  factorLabel: { color: COLORS.muted, fontSize: 10, width: 92 },
  factorTrack: { flex: 1, height: 6, borderRadius: 3, backgroundColor: COLORS.border, overflow: "hidden" },
  factorFill: { height: "100%", borderRadius: 3 },
  factorValue: { color: COLORS.text, fontSize: 10, fontWeight: "800", width: 28, textAlign: "right" },
  reasonCard: { backgroundColor: COLORS.surfaceRaised, borderWidth: 1, borderColor: "#2A4B52", borderRadius: 18, padding: 15, marginTop: 13 },
  signalMethod: { color: COLORS.muted, fontSize: 10, lineHeight: 15, marginTop: 14 },
  alertCard: { backgroundColor: "#2D2512", borderWidth: 1, borderColor: "#55431B", borderRadius: 16, padding: 14, marginTop: 13 },
  alertTitleRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  alertTitle: { color: COLORS.text, fontSize: 14, fontWeight: "800" },
  alertDescription: { color: "#D9C38C", fontSize: 10, lineHeight: 15, marginTop: 8 },
  settingsHero: { backgroundColor: COLORS.surfaceRaised, borderWidth: 1, borderColor: COLORS.border, borderRadius: 18, padding: 15, flexDirection: "row", alignItems: "center", gap: 11 },
  settingsIcon: { width: 38, height: 38, borderRadius: 13, backgroundColor: COLORS.cyan, alignItems: "center", justifyContent: "center" },
  settingsTitle: { color: COLORS.text, fontSize: 17, fontWeight: "800", marginTop: 5 },
  settingCard: { backgroundColor: COLORS.surface, borderWidth: 1, borderColor: COLORS.border, borderRadius: 17, padding: 14, marginTop: 11 },
  cardTitle: { color: COLORS.text, fontSize: 14, fontWeight: "800" },
  cardSubtitle: { color: COLORS.muted, fontSize: 10, lineHeight: 15, marginTop: 4 },
  modeRow: { flexDirection: "row", gap: 8, marginTop: 13 },
  modeButton: { flex: 1, borderWidth: 1, borderColor: COLORS.border, borderRadius: 11, paddingVertical: 11, alignItems: "center" },
  modeButtonActive: { borderColor: COLORS.cyan, backgroundColor: "#12363D" },
  modeButtonText: { color: COLORS.muted, fontSize: 10, fontWeight: "800" },
  modeButtonTextActive: { color: COLORS.cyan },
  stepper: { flexDirection: "row", alignItems: "center", alignSelf: "flex-end", gap: 13, marginTop: 11 },
  stepButton: { width: 30, height: 30, borderRadius: 10, borderWidth: 1, borderColor: COLORS.border, alignItems: "center", justifyContent: "center" },
  stepValue: { color: COLORS.cyan, fontSize: 16, fontWeight: "900", minWidth: 54, textAlign: "center" },
  notificationCard: { backgroundColor: COLORS.surface, borderWidth: 1, borderColor: COLORS.border, borderRadius: 17, padding: 14, marginTop: 11 },
  notificationTop: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  notificationStatus: { color: COLORS.muted, fontSize: 9, lineHeight: 14, marginTop: 10 },
  alertGrid: { flexDirection: "row", flexWrap: "wrap", gap: 7, marginTop: 13 },
  alertToggle: { flexDirection: "row", alignItems: "center", gap: 5, borderWidth: 1, borderColor: COLORS.border, borderRadius: 999, paddingHorizontal: 9, paddingVertical: 7 },
  alertToggleActive: { backgroundColor: COLORS.cyan, borderColor: COLORS.cyan },
  alertToggleText: { color: COLORS.muted, fontSize: 9, fontWeight: "700" },
  alertToggleTextActive: { color: COLORS.background },
  permissionButton: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 7, borderWidth: 1, borderColor: COLORS.cyan, borderRadius: 10, paddingVertical: 9, marginTop: 13 },
  permissionButtonText: { color: COLORS.cyan, fontSize: 10, fontWeight: "800" },
  bottomBar: { position: "absolute", left: 10, right: 10, bottom: 10, height: 70, borderRadius: 22, backgroundColor: "#14232A", borderWidth: 1, borderColor: COLORS.border, flexDirection: "row", alignItems: "center", justifyContent: "space-around", paddingHorizontal: 3 },
  navItem: { height: 58, minWidth: 57, alignItems: "center", justifyContent: "center", gap: 4, borderRadius: 15 },
  navLabel: { color: COLORS.muted, fontSize: 9, fontWeight: "700" },
  navLabelActive: { color: COLORS.cyan },
  navDot: { width: 4, height: 4, borderRadius: 2, backgroundColor: COLORS.cyan },
  pressed: { opacity: 0.72, transform: [{ scale: 0.98 }] },
});
