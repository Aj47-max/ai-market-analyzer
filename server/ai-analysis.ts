import { scoreSignal, type IndicatorSnapshot, type MarketBreadth, type MarketStatus, type MarketSymbol, type TechnicalLevels } from "../shared/market";

export type StructuredMarketInput = {
  symbol: MarketSymbol;
  price: number;
  marketStatus: MarketStatus;
  timestamp: number;
  levels: TechnicalLevels;
  indicators: IndicatorSnapshot;
  breadth: MarketBreadth;
};

export type StructuredAnalysisJson = {
  trend: "BULLISH" | "BEARISH" | "SIDEWAYS";
  signal: "BUY_CALL" | "BUY_PUT" | "WAIT" | "NO_TRADE";
  confidence: number;
  entry: number;
  stop_loss: number;
  target_1: number;
  target_2: number;
  reason: string[];
  risk_reward: number;
  validated: boolean;
  validation_messages: string[];
};

export function analyzeStructuredMarketData(input: StructuredMarketInput): StructuredAnalysisJson {
  const analysis = scoreSignal(input);
  return {
    trend: analysis.trend,
    signal: analysis.signal,
    confidence: analysis.confidence,
    entry: analysis.entry,
    stop_loss: analysis.stopLoss,
    target_1: analysis.target1,
    target_2: analysis.target2,
    reason: analysis.reasons,
    risk_reward: analysis.riskReward,
    validated: analysis.validated,
    validation_messages: analysis.validationMessages,
  };
}

export const AI_ANALYSIS_CONTRACT = {
  name: "market_signal_analysis",
  description: "JSON-only signal output derived exclusively from structured backend market data.",
  required: ["trend", "signal", "confidence", "entry", "stop_loss", "target_1", "target_2", "reason", "risk_reward", "validated", "validation_messages"],
};
