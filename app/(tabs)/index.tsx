import { useEffect, useMemo, useState } from "react";
import {
  FlatList,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { StatusBar } from "expo-status-bar";
import MaterialIcons from "@expo/vector-icons/MaterialIcons";

import { ScreenContainer } from "@/components/screen-container";

type Direction = "BULLISH" | "BEARISH";
type TabKey = "overview" | "watchlist" | "alerts";

type MarketSnapshot = {
  symbol: string;
  name: string;
  price: string;
  change: string;
  changePercent: string;
  direction: Direction;
  support: string[];
  resistance: string[];
  signal: string;
  stopLoss: string;
  targetOne: string;
  targetTwo: string;
  confidence: string;
  breadth: string;
};

const MARKET_SNAPSHOTS: MarketSnapshot[] = [
  {
    symbol: "NIFTY 50",
    name: "National Stock Exchange",
    price: "24,032.50",
    change: "+118.35",
    changePercent: "+0.49%",
    direction: "BULLISH",
    support: ["23,900", "23,850"],
    resistance: ["24,050", "24,100"],
    signal: "BUY ABOVE 24,050",
    stopLoss: "23,980",
    targetOne: "24,100",
    targetTwo: "24,180",
    confidence: "82%",
    breadth: "34 / 16",
  },
  {
    symbol: "BANK NIFTY",
    name: "Financial Services Index",
    price: "51,842.10",
    change: "+284.60",
    changePercent: "+0.55%",
    direction: "BULLISH",
    support: ["51,520", "51,300"],
    resistance: ["52,000", "52,280"],
    signal: "BUY ABOVE 52,000",
    stopLoss: "51,720",
    targetOne: "52,280",
    targetTwo: "52,520",
    confidence: "76%",
    breadth: "9 / 3",
  },
  {
    symbol: "SENSEX",
    name: "BSE Benchmark Index",
    price: "79,214.60",
    change: "-42.15",
    changePercent: "-0.05%",
    direction: "BEARISH",
    support: ["78,950", "78,720"],
    resistance: ["79,480", "79,760"],
    signal: "SELL BELOW 78,950",
    stopLoss: "79,280",
    targetOne: "78,720",
    targetTwo: "78,450",
    confidence: "68%",
    breadth: "20 / 28",
  },
];

const NAV_ITEMS: { key: TabKey; label: string; icon: keyof typeof MaterialIcons.glyphMap }[] = [
  { key: "overview", label: "Overview", icon: "space-dashboard" },
  { key: "watchlist", label: "Watchlist", icon: "star-border" },
  { key: "alerts", label: "Alerts", icon: "notifications-none" },
];

function formatUpdated(timestamp: number) {
  if (!timestamp) return "Waiting for refresh";
  return `Updated ${new Date(timestamp).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}`;
}

function hasMarketOpenedToday() {
  const parts = new Intl.DateTimeFormat("en-IN", {
    timeZone: "Asia/Kolkata",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(new Date());
  const hour = Number(parts.find((part) => part.type === "hour")?.value ?? 0);
  const minute = Number(parts.find((part) => part.type === "minute")?.value ?? 0);
  return hour * 60 + minute >= 9 * 60 + 15;
}

export default function HomeScreen() {
  const [selectedSymbol, setSelectedSymbol] = useState("NIFTY 50");
  const [activeTab, setActiveTab] = useState<TabKey>("overview");
  const [pickerOpen, setPickerOpen] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [updatedAt, setUpdatedAt] = useState(Date.now());
  const [marketOpen, setMarketOpen] = useState(hasMarketOpenedToday());

  useEffect(() => {
    const interval = setInterval(() => setMarketOpen(hasMarketOpenedToday()), 30_000);
    return () => clearInterval(interval);
  }, []);

  const selectedMarket = useMemo(
    () => MARKET_SNAPSHOTS.find((market) => market.symbol === selectedSymbol) ?? MARKET_SNAPSHOTS[0],
    [selectedSymbol],
  );

  const onRefresh = () => {
    setRefreshing(true);
    setTimeout(() => {
      setUpdatedAt(Date.now());
      setRefreshing(false);
    }, 650);
  };

  return (
    <ScreenContainer edges={["top", "left", "right", "bottom"]} containerClassName="bg-background">
      <StatusBar style="light" />
      <FlatList
        data={activeTab === "overview" ? [selectedMarket] : []}
        keyExtractor={(item) => item.symbol}
        renderItem={() => (
          <OverviewContent
            market={selectedMarket}
            pickerOpen={pickerOpen}
            setPickerOpen={setPickerOpen}
            updatedAt={updatedAt}
            marketOpen={marketOpen}
            onSelectMarket={(symbol) => {
              setSelectedSymbol(symbol);
              setPickerOpen(false);
              setUpdatedAt(Date.now());
            }}
          />
        )}
        ListHeaderComponent={
          <Header
            activeTab={activeTab}
            selectedMarket={selectedMarket}
            pickerOpen={pickerOpen}
            setPickerOpen={setPickerOpen}
            onRefresh={onRefresh}
            refreshing={refreshing}
          />
        }
        ListEmptyComponent={
          activeTab === "watchlist" ? (
            <WatchlistContent
              selectedSymbol={selectedSymbol}
              onSelectMarket={(symbol) => {
                setSelectedSymbol(symbol);
                setActiveTab("overview");
                setUpdatedAt(Date.now());
              }}
            />
          ) : (
            <AlertsContent market={selectedMarket} />
          )
        }
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor="#32D6E8" />}
        contentContainerStyle={styles.listContent}
        showsVerticalScrollIndicator={false}
      />
      <View style={styles.bottomBar}>
        {NAV_ITEMS.map((item) => {
          const active = activeTab === item.key;
          return (
            <Pressable
              key={item.key}
              accessibilityRole="button"
              accessibilityState={{ selected: active }}
              onPress={() => setActiveTab(item.key)}
              style={({ pressed }) => [styles.navItem, pressed && styles.pressed]}
            >
              <MaterialIcons name={item.icon} size={21} color={active ? COLORS.cyan : COLORS.muted} />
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
  activeTab,
  selectedMarket,
  pickerOpen,
  setPickerOpen,
  onRefresh,
  refreshing,
}: {
  activeTab: TabKey;
  selectedMarket: MarketSnapshot;
  pickerOpen: boolean;
  setPickerOpen: (open: boolean) => void;
  onRefresh: () => void;
  refreshing: boolean;
}) {
  return (
    <View style={styles.header}>
      <View style={styles.brandRow}>
        <View style={styles.brandMark}>
          <MaterialIcons name="show-chart" size={19} color={COLORS.background} />
        </View>
        <View>
          <Text style={styles.eyebrow}>AI MARKET ANALYZER</Text>
          <Text style={styles.headerSubtitle}>Offline signal desk · Indian indices</Text>
        </View>
        <Pressable onPress={onRefresh} style={({ pressed }) => [styles.refreshButton, pressed && styles.pressed]}>
          <MaterialIcons name="refresh" size={20} color={refreshing ? COLORS.cyan : COLORS.muted} />
        </Pressable>
      </View>
      <View style={styles.titleRow}>
        <View>
          <Text style={styles.pageTitle}>{activeTab === "overview" ? "Market pulse" : activeTab === "watchlist" ? "Watchlist" : "Signal alerts"}</Text>
          <Text style={styles.pageSubtitle}>{activeTab === "overview" ? "A quick read before your next move" : "Local snapshot · tap an item to explore"}</Text>
        </View>
        <View style={styles.livePill}>
          <View style={styles.liveDot} />
          <Text style={styles.liveText}>LOCAL</Text>
        </View>
      </View>
      {activeTab === "overview" ? (
        <Pressable onPress={() => setPickerOpen(!pickerOpen)} style={({ pressed }) => [styles.selector, pressed && styles.pressed]}>
          <View>
            <Text style={styles.selectorLabel}>TRACKING</Text>
            <Text style={styles.selectorValue}>{selectedMarket.symbol}</Text>
          </View>
          <MaterialIcons name={pickerOpen ? "keyboard-arrow-up" : "keyboard-arrow-down"} size={22} color={COLORS.cyan} />
        </Pressable>
      ) : null}
    </View>
  );
}

function OverviewContent({
  market,
  pickerOpen,
  setPickerOpen,
  onSelectMarket,
  updatedAt,
  marketOpen,
}: {
  market: MarketSnapshot;
  pickerOpen: boolean;
  setPickerOpen: (open: boolean) => void;
  onSelectMarket: (symbol: string) => void;
  updatedAt: number;
  marketOpen: boolean;
}) {
  return (
    <View>
      {pickerOpen ? (
        <View style={styles.pickerCard}>
          {MARKET_SNAPSHOTS.map((item) => (
            <Pressable key={item.symbol} onPress={() => onSelectMarket(item.symbol)} style={({ pressed }) => [styles.pickerRow, pressed && styles.pressed]}>
              <View>
                <Text style={styles.pickerSymbol}>{item.symbol}</Text>
                <Text style={styles.pickerName}>{item.name}</Text>
              </View>
              <View style={styles.pickerPriceBlock}>
                <Text style={styles.pickerPrice}>{item.price}</Text>
                <Text style={[styles.pickerChange, item.direction === "BEARISH" && styles.bearishText]}>{item.changePercent}</Text>
              </View>
            </Pressable>
          ))}
        </View>
      ) : null}

      <View style={styles.priceCard}>
        <View style={styles.priceTopRow}>
          <View>
            <Text style={styles.marketName}>{market.name}</Text>
            <Text style={styles.marketSymbol}>{market.symbol}</Text>
          </View>
          <View style={[styles.directionPill, market.direction === "BEARISH" && styles.bearishPill]}>
            <View style={[styles.directionDot, market.direction === "BEARISH" && styles.bearishDot]} />
            <Text style={[styles.directionText, market.direction === "BEARISH" && styles.bearishText]}>{market.direction}</Text>
          </View>
        </View>
        <View style={styles.priceRow}>
          <Text style={styles.price}>{market.price}</Text>
          <View style={styles.changeBlock}>
            <Text style={[styles.change, market.direction === "BEARISH" && styles.bearishText]}>{market.change}</Text>
            <Text style={[styles.changePercent, market.direction === "BEARISH" && styles.bearishText]}>{market.changePercent} today</Text>
          </View>
        </View>
        <View style={styles.sparkline}>
          {[24, 34, 30, 43, 39, 52, 48, 60, 56, 70].map((height, index) => (
            <View key={`${height}-${index}`} style={[styles.sparkBar, { height }, market.direction === "BEARISH" && styles.bearishBar, index === 9 && styles.lastSparkBar]} />
          ))}
        </View>
        <Text style={styles.updatedText}>{formatUpdated(updatedAt)} · model snapshot</Text>
      </View>

      <View style={styles.levelGrid}>
        <LevelCard label="SUPPORT" levels={market.support} color={COLORS.cyan} icon="south-west" />
        <LevelCard label="RESISTANCE" levels={market.resistance} color={COLORS.amber} icon="north-east" />
      </View>

      <View style={styles.signalCard}>
        <View style={styles.signalHeader}>
          <View style={styles.signalIcon}><MaterialIcons name="auto-graph" size={17} color={COLORS.background} /></View>
          <View style={styles.signalHeaderCopy}>
            <Text style={styles.signalEyebrow}>DAILY SIGNAL</Text>
            <Text style={styles.signalCaption}>{marketOpen ? "Market open · local momentum snapshot" : "Unlocks after 09:15 IST market open"}</Text>
          </View>
          <View style={styles.confidencePill}><Text style={styles.confidenceText}>{market.confidence} confidence</Text></View>
        </View>
        <Text style={styles.signalTitle}>{marketOpen ? market.signal : "SIGNAL LOCKED PRE-OPEN"}</Text>
        <View style={styles.signalDivider} />
        <View style={styles.tradeGrid}>
          <TradeStat label="STOP LOSS" value={marketOpen ? market.stopLoss : "—"} tone="red" />
          <TradeStat label="TARGET 1" value={marketOpen ? market.targetOne : "—"} tone="cyan" />
          <TradeStat label="TARGET 2" value={marketOpen ? market.targetTwo : "—"} tone="green" />
        </View>
      </View>

      <View style={styles.sectionHeading}>
        <Text style={styles.sectionTitle}>Market breadth</Text>
        <Text style={styles.sectionMeta}>Advancers / decliners</Text>
      </View>
      <View style={styles.breadthCard}>
        <View style={styles.breadthTrack}><View style={[styles.breadthFill, { width: market.direction === "BULLISH" ? "68%" : "42%" }]} /></View>
        <View style={styles.breadthRow}>
          <View><Text style={styles.breadthValue}>{market.breadth}</Text><Text style={styles.breadthLabel}>components moving</Text></View>
          <Text style={styles.breadthStatus}>{market.direction === "BULLISH" ? "Buying pressure" : "Defensive tape"}</Text>
        </View>
      </View>
      <View style={{ height: 104 }} />
    </View>
  );
}

function LevelCard({ label, levels, color, icon }: { label: string; levels: string[]; color: string; icon: keyof typeof MaterialIcons.glyphMap }) {
  return (
    <View style={styles.levelCard}>
      <View style={styles.levelHeader}><Text style={styles.levelLabel}>{label}</Text><MaterialIcons name={icon} size={17} color={color} /></View>
      <Text style={[styles.levelValue, { color }]}>{levels[0]}</Text>
      <Text style={styles.levelSecondary}>{levels[1]}</Text>
    </View>
  );
}

function TradeStat({ label, value, tone }: { label: string; value: string; tone: "red" | "cyan" | "green" }) {
  return <View style={styles.tradeStat}><Text style={styles.tradeLabel}>{label}</Text><Text style={[styles.tradeValue, tone === "red" ? styles.redText : tone === "green" ? styles.greenText : styles.cyanText]}>{value}</Text></View>;
}

function WatchlistContent({ selectedSymbol, onSelectMarket }: { selectedSymbol: string; onSelectMarket: (symbol: string) => void }) {
  return (
    <View style={styles.secondaryContent}>
      <View style={styles.secondaryIntro}><Text style={styles.secondaryKicker}>SAVED INDICES</Text><Text style={styles.secondaryDescription}>Keep a short list of benchmarks close at hand.</Text></View>
      <View style={styles.watchlistCard}>
        {MARKET_SNAPSHOTS.map((market, index) => (
          <Pressable key={market.symbol} onPress={() => onSelectMarket(market.symbol)} style={({ pressed }) => [styles.watchRow, pressed && styles.pressed, index < MARKET_SNAPSHOTS.length - 1 && styles.rowBorder]}>
            <View style={styles.watchIcon}><MaterialIcons name={market.symbol === selectedSymbol ? "star" : "star-border"} size={19} color={market.symbol === selectedSymbol ? COLORS.amber : COLORS.muted} /></View>
            <View style={styles.watchCopy}><Text style={styles.watchSymbol}>{market.symbol}</Text><Text style={styles.watchName}>{market.name}</Text></View>
            <View style={styles.watchNumbers}><Text style={styles.watchPrice}>{market.price}</Text><Text style={[styles.watchChange, market.direction === "BEARISH" && styles.bearishText]}>{market.changePercent}</Text></View>
            <MaterialIcons name="chevron-right" size={19} color={COLORS.muted} />
          </Pressable>
        ))}
      </View>
      <View style={styles.infoStrip}><MaterialIcons name="info-outline" size={17} color={COLORS.cyan} /><Text style={styles.infoText}>Prices shown are locally bundled snapshots for interface preview.</Text></View>
    </View>
  );
}

function AlertsContent({ market }: { market: MarketSnapshot }) {
  return (
    <View style={styles.secondaryContent}>
      <View style={styles.secondaryIntro}><Text style={styles.secondaryKicker}>SIGNAL MONITOR</Text><Text style={styles.secondaryDescription}>Thresholds worth watching across your market view.</Text></View>
      <View style={styles.alertCard}>
        <View style={styles.alertTop}><View style={styles.alertIcon}><MaterialIcons name="notifications-active" size={18} color={COLORS.background} /></View><View><Text style={styles.alertTitle}>{market.symbol} breakout alert</Text><Text style={styles.alertMeta}>Above {market.resistance[0]} · {market.confidence} model confidence</Text></View></View>
        <View style={styles.alertRule}><View style={styles.alertLine} /><Text style={styles.alertRuleText}>{market.signal}</Text></View>
        <Pressable onPress={() => undefined} style={({ pressed }) => [styles.alertButton, pressed && styles.pressed]}><Text style={styles.alertButtonText}>Review signal</Text><MaterialIcons name="arrow-forward" size={17} color={COLORS.background} /></Pressable>
      </View>
      <View style={styles.mutedAlert}><MaterialIcons name="notifications-none" size={18} color={COLORS.muted} /><View><Text style={styles.mutedAlertTitle}>No other alerts configured</Text><Text style={styles.mutedAlertText}>Add a threshold from a market detail view.</Text></View></View>
    </View>
  );
}

const COLORS = {
  background: "#0B1115",
  surface: "#121C22",
  surfaceRaised: "#17242B",
  border: "#23333B",
  cyan: "#32D6E8",
  green: "#35D07F",
  amber: "#F5B942",
  red: "#FF6F78",
  text: "#F4F8FA",
  muted: "#8FA5AF",
};

const styles = StyleSheet.create({
  listContent: { paddingHorizontal: 18, paddingBottom: 20 },
  header: { paddingTop: 8, paddingBottom: 18 },
  brandRow: { flexDirection: "row", alignItems: "center", gap: 10 },
  brandMark: { width: 34, height: 34, borderRadius: 11, backgroundColor: COLORS.cyan, alignItems: "center", justifyContent: "center" },
  eyebrow: { color: COLORS.text, fontSize: 12, fontWeight: "800", letterSpacing: 1.2 },
  headerSubtitle: { color: COLORS.muted, fontSize: 11, marginTop: 2 },
  refreshButton: { marginLeft: "auto", width: 38, height: 38, borderRadius: 14, borderWidth: 1, borderColor: COLORS.border, alignItems: "center", justifyContent: "center" },
  titleRow: { flexDirection: "row", alignItems: "flex-end", justifyContent: "space-between", marginTop: 26 },
  pageTitle: { color: COLORS.text, fontSize: 28, fontWeight: "800", letterSpacing: -0.7 },
  pageSubtitle: { color: COLORS.muted, fontSize: 13, marginTop: 5 },
  livePill: { flexDirection: "row", alignItems: "center", gap: 6, borderWidth: 1, borderColor: "#23513D", backgroundColor: "#10261E", paddingHorizontal: 10, paddingVertical: 6, borderRadius: 999 },
  liveDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: COLORS.green },
  liveText: { color: COLORS.green, fontSize: 10, fontWeight: "800", letterSpacing: 0.8 },
  selector: { marginTop: 18, backgroundColor: COLORS.surface, borderWidth: 1, borderColor: COLORS.border, borderRadius: 16, padding: 15, flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  selectorLabel: { color: COLORS.muted, fontSize: 10, fontWeight: "800", letterSpacing: 1.1 },
  selectorValue: { color: COLORS.text, fontSize: 18, fontWeight: "800", marginTop: 3 },
  pickerCard: { backgroundColor: COLORS.surfaceRaised, borderWidth: 1, borderColor: COLORS.border, borderRadius: 16, overflow: "hidden", marginBottom: 12 },
  pickerRow: { paddingHorizontal: 15, paddingVertical: 13, flexDirection: "row", alignItems: "center", justifyContent: "space-between", borderBottomColor: COLORS.border, borderBottomWidth: 1 },
  pickerSymbol: { color: COLORS.text, fontSize: 14, fontWeight: "800" },
  pickerName: { color: COLORS.muted, fontSize: 11, marginTop: 3 },
  pickerPriceBlock: { alignItems: "flex-end" },
  pickerPrice: { color: COLORS.text, fontSize: 13, fontWeight: "700" },
  pickerChange: { color: COLORS.green, fontSize: 11, marginTop: 3, fontWeight: "700" },
  priceCard: { backgroundColor: COLORS.surface, borderRadius: 22, borderWidth: 1, borderColor: COLORS.border, padding: 18, overflow: "hidden" },
  priceTopRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "flex-start" },
  marketName: { color: COLORS.muted, fontSize: 12 },
  marketSymbol: { color: COLORS.text, fontSize: 18, fontWeight: "800", marginTop: 3 },
  directionPill: { flexDirection: "row", alignItems: "center", gap: 6, backgroundColor: "#11281F", borderColor: "#245F43", borderWidth: 1, borderRadius: 999, paddingHorizontal: 9, paddingVertical: 6 },
  directionDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: COLORS.green },
  directionText: { color: COLORS.green, fontSize: 10, fontWeight: "800", letterSpacing: 0.6 },
  bearishPill: { backgroundColor: "#2C181D", borderColor: "#6B3038" },
  bearishDot: { backgroundColor: COLORS.red },
  bearishText: { color: COLORS.red },
  priceRow: { flexDirection: "row", alignItems: "flex-end", marginTop: 20 },
  price: { color: COLORS.text, fontSize: 37, fontWeight: "800", letterSpacing: -1.1 },
  changeBlock: { marginLeft: 11, marginBottom: 5 },
  change: { color: COLORS.green, fontSize: 13, fontWeight: "800" },
  changePercent: { color: COLORS.green, fontSize: 11, marginTop: 2 },
  sparkline: { height: 78, flexDirection: "row", alignItems: "flex-end", gap: 7, marginTop: 15, paddingTop: 10 },
  sparkBar: { width: 7, backgroundColor: COLORS.cyan, borderRadius: 4, opacity: 0.85 },
  lastSparkBar: { backgroundColor: COLORS.green, width: 9, opacity: 1 },
  bearishBar: { backgroundColor: COLORS.red },
  updatedText: { color: COLORS.muted, fontSize: 10, marginTop: 12 },
  levelGrid: { flexDirection: "row", gap: 12, marginTop: 12 },
  levelCard: { flex: 1, backgroundColor: COLORS.surface, borderRadius: 18, borderWidth: 1, borderColor: COLORS.border, padding: 15 },
  levelHeader: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  levelLabel: { color: COLORS.muted, fontSize: 10, fontWeight: "800", letterSpacing: 0.9 },
  levelValue: { fontSize: 20, fontWeight: "800", marginTop: 13 },
  levelSecondary: { color: COLORS.text, opacity: 0.65, fontSize: 14, fontWeight: "700", marginTop: 3 },
  signalCard: { backgroundColor: COLORS.surfaceRaised, borderWidth: 1, borderColor: "#2A4B52", borderRadius: 22, padding: 17, marginTop: 12 },
  signalHeader: { flexDirection: "row", alignItems: "center" },
  signalIcon: { width: 32, height: 32, borderRadius: 11, backgroundColor: COLORS.cyan, alignItems: "center", justifyContent: "center" },
  signalHeaderCopy: { marginLeft: 10 },
  signalEyebrow: { color: COLORS.cyan, fontSize: 11, fontWeight: "900", letterSpacing: 1.2 },
  signalCaption: { color: COLORS.muted, fontSize: 10, marginTop: 2 },
  confidencePill: { marginLeft: "auto", backgroundColor: "#163B35", borderRadius: 8, paddingHorizontal: 8, paddingVertical: 5 },
  confidenceText: { color: COLORS.green, fontSize: 10, fontWeight: "800" },
  signalTitle: { color: COLORS.text, fontSize: 21, fontWeight: "800", marginTop: 19, letterSpacing: -0.25 },
  signalDivider: { height: 1, backgroundColor: COLORS.border, marginTop: 17, marginBottom: 14 },
  tradeGrid: { flexDirection: "row", justifyContent: "space-between" },
  tradeStat: { flex: 1 },
  tradeLabel: { color: COLORS.muted, fontSize: 9, fontWeight: "800", letterSpacing: 0.7 },
  tradeValue: { fontSize: 16, fontWeight: "800", marginTop: 6 },
  redText: { color: COLORS.red },
  cyanText: { color: COLORS.cyan },
  greenText: { color: COLORS.green },
  sectionHeading: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginTop: 25, marginBottom: 10 },
  sectionTitle: { color: COLORS.text, fontSize: 16, fontWeight: "800" },
  sectionMeta: { color: COLORS.muted, fontSize: 11 },
  breadthCard: { backgroundColor: COLORS.surface, borderWidth: 1, borderColor: COLORS.border, borderRadius: 18, padding: 16 },
  breadthTrack: { height: 8, borderRadius: 4, backgroundColor: "#38262D", overflow: "hidden" },
  breadthFill: { height: "100%", backgroundColor: COLORS.green, borderRadius: 4 },
  breadthRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "flex-end", marginTop: 13 },
  breadthValue: { color: COLORS.text, fontSize: 18, fontWeight: "800" },
  breadthLabel: { color: COLORS.muted, fontSize: 11, marginTop: 3 },
  breadthStatus: { color: COLORS.green, fontSize: 11, fontWeight: "700" },
  secondaryContent: { paddingTop: 14 },
  secondaryIntro: { marginBottom: 17 },
  secondaryKicker: { color: COLORS.cyan, fontSize: 11, fontWeight: "900", letterSpacing: 1.1 },
  secondaryDescription: { color: COLORS.muted, fontSize: 14, lineHeight: 20, marginTop: 6 },
  watchlistCard: { backgroundColor: COLORS.surface, borderWidth: 1, borderColor: COLORS.border, borderRadius: 20, overflow: "hidden" },
  watchRow: { minHeight: 82, flexDirection: "row", alignItems: "center", paddingHorizontal: 15, gap: 11 },
  rowBorder: { borderBottomWidth: 1, borderBottomColor: COLORS.border },
  watchIcon: { width: 33, height: 33, borderRadius: 12, backgroundColor: COLORS.surfaceRaised, alignItems: "center", justifyContent: "center" },
  watchCopy: { flex: 1 },
  watchSymbol: { color: COLORS.text, fontSize: 14, fontWeight: "800" },
  watchName: { color: COLORS.muted, fontSize: 10, marginTop: 4 },
  watchNumbers: { alignItems: "flex-end" },
  watchPrice: { color: COLORS.text, fontSize: 13, fontWeight: "700" },
  watchChange: { color: COLORS.green, fontSize: 11, marginTop: 4, fontWeight: "700" },
  infoStrip: { flexDirection: "row", alignItems: "center", gap: 8, marginTop: 14, padding: 12, backgroundColor: "#10242A", borderRadius: 13 },
  infoText: { flex: 1, color: COLORS.muted, fontSize: 11, lineHeight: 16 },
  alertCard: { backgroundColor: COLORS.surfaceRaised, borderWidth: 1, borderColor: "#2A4B52", borderRadius: 20, padding: 16 },
  alertTop: { flexDirection: "row", alignItems: "center", gap: 11 },
  alertIcon: { width: 34, height: 34, borderRadius: 12, backgroundColor: COLORS.amber, alignItems: "center", justifyContent: "center" },
  alertTitle: { color: COLORS.text, fontSize: 14, fontWeight: "800" },
  alertMeta: { color: COLORS.muted, fontSize: 11, marginTop: 4 },
  alertRule: { flexDirection: "row", alignItems: "center", marginTop: 18, gap: 8 },
  alertLine: { width: 4, height: 31, borderRadius: 2, backgroundColor: COLORS.amber },
  alertRuleText: { color: COLORS.amber, fontSize: 16, fontWeight: "800" },
  alertButton: { marginTop: 18, backgroundColor: COLORS.cyan, borderRadius: 12, minHeight: 44, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8 },
  alertButtonText: { color: COLORS.background, fontSize: 13, fontWeight: "800" },
  mutedAlert: { flexDirection: "row", gap: 11, alignItems: "center", backgroundColor: COLORS.surface, borderWidth: 1, borderColor: COLORS.border, borderRadius: 16, padding: 15, marginTop: 12 },
  mutedAlertTitle: { color: COLORS.text, fontSize: 13, fontWeight: "700" },
  mutedAlertText: { color: COLORS.muted, fontSize: 11, marginTop: 3 },
  bottomBar: { position: "absolute", left: 14, right: 14, bottom: 12, height: 72, borderRadius: 23, backgroundColor: "#142027", borderWidth: 1, borderColor: COLORS.border, flexDirection: "row", alignItems: "center", justifyContent: "space-around", paddingHorizontal: 6 },
  navItem: { height: 60, minWidth: 82, alignItems: "center", justifyContent: "center", gap: 4, borderRadius: 16 },
  navLabel: { color: COLORS.muted, fontSize: 10, fontWeight: "700" },
  navLabelActive: { color: COLORS.cyan },
  navDot: { width: 4, height: 4, borderRadius: 2, backgroundColor: COLORS.cyan },
  pressed: { opacity: 0.72, transform: [{ scale: 0.98 }] },
});
