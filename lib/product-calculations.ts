export interface ProductCalculationInput {
  suggestedPrice?: number;
  productCostCny?: number;
  commissionRate?: number;
  exchangeRate?: number;
  shippingCost?: number;
  lengthCm?: number;
  widthCm?: number;
  heightCm?: number;
  weightG?: number;
  suggestedQuantity?: number;
  inventoryQuantity?: number;
  /** 预计从 Amazon 运营中心出库的日期；未提供时使用计算当天。 */
  calculationDate?: Date | string;
}

export type FbaRateSeason = "off_peak" | "peak";

export interface ProductCalculationResult {
  longestCm?: number;
  medianCm?: number;
  shortestCm?: number;
  actualWeightOz?: number;
  dimensionalWeightOz?: number;
  billingWeightOz?: number;
  volumetricWeightKg?: number;
  billingWeightLb?: number;
  fbaSizeTier?: string;
  fbaRateKey?: string;
  fbaPriceBand?: "<$10" | "$10–$50" | ">$50";
  fbaRateSeason?: FbaRateSeason;
  fbaPeakAddOn?: number;
  fbaLargeSurcharge?: number;
  fbaBaseFee?: number;
  fbaFuelSurcharge?: number;
  offPeakFbaBaseFee?: number;
  offPeakFuelSurcharge?: number;
  offPeakFbaFee?: number;
  peakFbaBaseFee?: number;
  peakFuelSurcharge?: number;
  peakFbaFee?: number;
  peakFbaIncrease?: number;
  fbaFee?: number;
  salePrice?: number;
  commissionAmount?: number;
  productCostUsd?: number;
  shippingCostUsd?: number;
  profitAmount?: number;
  profitMargin?: number;
  offPeakProfitAmount?: number;
  offPeakProfitMargin?: number;
  peakProfitAmount?: number;
  peakProfitMargin?: number;
  inventoryValue?: number;
}

type PriceBandIndex = 0 | 1 | 2;
type SizeTier = "small" | "large";

interface StandardSizeRate {
  key: string;
  tier: SizeTier;
  maxOunces: number;
  offPeak: readonly [number, number, number];
  peakAddOn: number;
}

const GRAMS_PER_OUNCE = 28.349523125;
const POUNDS_TO_KG = 0.45359237;
const DIMENSIONAL_WEIGHT_DIVISOR = 139;
const FUEL_SURCHARGE_RATE = 0.035;
const LARGE_STANDARD_ABOVE_3LB_PER_4OZ = 0.08;
const COMPARISON_EPSILON = 1e-9;

/**
 * Source: 亚马逊FBA配送费计算表_2026.xlsx and FBA费用计算伪代码.md.
 * Fee tuples are ordered as: < $10, $10–$50, > $50.
 */
const STANDARD_SIZE_RATES: readonly StandardSizeRate[] = [
  { key: "SS02", tier: "small", maxOunces: 2, offPeak: [2.43, 3.32, 3.58], peakAddOn: 0.19 },
  { key: "SS04", tier: "small", maxOunces: 4, offPeak: [2.49, 3.42, 3.68], peakAddOn: 0.19 },
  { key: "SS06", tier: "small", maxOunces: 6, offPeak: [2.56, 3.45, 3.71], peakAddOn: 0.20 },
  { key: "SS08", tier: "small", maxOunces: 8, offPeak: [2.66, 3.54, 3.80], peakAddOn: 0.20 },
  { key: "SS10", tier: "small", maxOunces: 10, offPeak: [2.77, 3.68, 3.94], peakAddOn: 0.21 },
  { key: "SS12", tier: "small", maxOunces: 12, offPeak: [2.82, 3.78, 4.04], peakAddOn: 0.21 },
  { key: "SS14", tier: "small", maxOunces: 14, offPeak: [2.92, 3.91, 4.17], peakAddOn: 0.22 },
  { key: "SS16", tier: "small", maxOunces: 16, offPeak: [2.95, 3.96, 4.22], peakAddOn: 0.22 },
  { key: "LS04", tier: "large", maxOunces: 4, offPeak: [2.91, 3.73, 3.99], peakAddOn: 0.24 },
  { key: "LS08", tier: "large", maxOunces: 8, offPeak: [3.13, 3.95, 4.21], peakAddOn: 0.26 },
  { key: "LS12", tier: "large", maxOunces: 12, offPeak: [3.38, 4.20, 4.46], peakAddOn: 0.28 },
  { key: "LS16", tier: "large", maxOunces: 16, offPeak: [3.78, 4.60, 4.86], peakAddOn: 0.29 },
  { key: "LS20", tier: "large", maxOunces: 20, offPeak: [4.22, 5.04, 5.30], peakAddOn: 0.30 },
  { key: "LS24", tier: "large", maxOunces: 24, offPeak: [4.60, 5.42, 5.68], peakAddOn: 0.31 },
  { key: "LS28", tier: "large", maxOunces: 28, offPeak: [4.75, 5.57, 5.83], peakAddOn: 0.32 },
  { key: "LS32", tier: "large", maxOunces: 32, offPeak: [5.00, 5.82, 6.08], peakAddOn: 0.33 },
  { key: "LS36", tier: "large", maxOunces: 36, offPeak: [5.10, 5.92, 6.18], peakAddOn: 0.37 },
  { key: "LS40", tier: "large", maxOunces: 40, offPeak: [5.28, 6.10, 6.36], peakAddOn: 0.39 },
  { key: "LS44", tier: "large", maxOunces: 44, offPeak: [5.44, 6.26, 6.52], peakAddOn: 0.40 },
  { key: "LS48", tier: "large", maxOunces: 48, offPeak: [5.85, 6.67, 6.93], peakAddOn: 0.41 },
  { key: "LSGT3", tier: "large", maxOunces: 320, offPeak: [6.15, 6.97, 7.23], peakAddOn: 0.54 },
] as const;

const round = (value: number, digits = 2) => Number(value.toFixed(digits));

function priceBand(price: number): { index: PriceBandIndex; label: ProductCalculationResult["fbaPriceBand"] } {
  if (price < 10) return { index: 0, label: "<$10" };
  if (price <= 50) return { index: 1, label: "$10–$50" };
  return { index: 2, label: ">$50" };
}

function resolveCalculationDate(value?: Date | string) {
  if (value instanceof Date && !Number.isNaN(value.getTime())) return value;
  if (typeof value === "string") {
    const parsed = new Date(value.length === 10 ? `${value}T12:00:00` : value);
    if (!Number.isNaN(parsed.getTime())) return parsed;
  }
  return new Date();
}

function rateSeason(value?: Date | string): FbaRateSeason {
  const date = resolveCalculationDate(value);
  const calendarDate = date.getFullYear() * 10000 + (date.getMonth() + 1) * 100 + date.getDate();
  return calendarDate >= 20261015 && calendarDate <= 20270114 ? "peak" : "off_peak";
}

function feeIncludingFuel(baseFee: number) {
  const fuel = round(baseFee * FUEL_SURCHARGE_RATE);
  return { fuel, total: round(baseFee + fuel) };
}

function findRate(tier: SizeTier, billableOunces: number) {
  return STANDARD_SIZE_RATES.find((rate) => rate.tier === tier && billableOunces <= rate.maxOunces + COMPARISON_EPSILON);
}

/**
 * Amazon.com US 2026 非服装、非危险品标准尺寸 FBA 配送费。
 * 小号标准件只按实重计费；大号标准件取实重和体积重较大值。
 * 2026-10-15 至 2027-01-14 自动使用旺季费率，其他日期使用淡季费率。
 */
export function calculateFbaFee(
  input: Pick<ProductCalculationInput, "suggestedPrice" | "lengthCm" | "widthCm" | "heightCm" | "weightG" | "calculationDate">,
): ProductCalculationResult {
  const { suggestedPrice: price, lengthCm, widthCm, heightCm, weightG, calculationDate } = input;
  if (typeof price !== "number" || price <= 0) return {};
  if (![lengthCm, widthCm, heightCm, weightG].every((value) => typeof value === "number" && value > 0)) return {};

  const dimensionsCm = [lengthCm!, widthCm!, heightCm!].sort((a, b) => b - a);
  const [longestCm, medianCm, shortestCm] = dimensionsCm;
  const dimensionsIn = dimensionsCm.map((value) => value / 2.54);
  const actualOunces = weightG! / GRAMS_PER_OUNCE;
  const dimensionalLb = dimensionsIn.reduce((product, value) => product * value, 1) / DIMENSIONAL_WEIGHT_DIVISOR;
  const dimensionalOunces = dimensionalLb * 16;
  const largeBillableOunces = Math.max(actualOunces, dimensionalOunces);
  const volumetricWeightKg = dimensionalLb * POUNDS_TO_KG;
  const band = priceBand(price);
  const measurementResult: ProductCalculationResult = {
    longestCm: round(longestCm),
    medianCm: round(medianCm),
    shortestCm: round(shortestCm),
    actualWeightOz: round(actualOunces, 6),
    dimensionalWeightOz: round(dimensionalOunces, 6),
    volumetricWeightKg: round(volumetricWeightKg, 3),
    fbaPriceBand: band.label,
  };

  const isSmallStandard = longestCm <= 38.10 + COMPARISON_EPSILON
    && medianCm <= 30.48 + COMPARISON_EPSILON
    && shortestCm <= 1.905 + COMPARISON_EPSILON
    && actualOunces <= 16 + COMPARISON_EPSILON;
  const isLargeStandard = longestCm <= 45.72 + COMPARISON_EPSILON
    && medianCm <= 35.56 + COMPARISON_EPSILON
    && shortestCm <= 20.32 + COMPARISON_EPSILON
    && largeBillableOunces <= 320 + COMPARISON_EPSILON;

  const tier: SizeTier | undefined = isSmallStandard ? "small" : isLargeStandard ? "large" : undefined;
  if (!tier) {
    return {
      ...measurementResult,
      fbaSizeTier: "超出标准件范围",
    };
  }

  const billableOunces = tier === "small" ? actualOunces : largeBillableOunces;
  const rate = findRate(tier, billableOunces);
  if (!rate) {
    return {
      ...measurementResult,
      fbaSizeTier: "超出标准件范围",
    };
  }

  const aboveThreePoundCharge = rate.key === "LSGT3"
    ? Math.ceil(Math.max(0, billableOunces - 48) / 4 - COMPARISON_EPSILON) * LARGE_STANDARD_ABOVE_3LB_PER_4OZ
    : 0;
  const offPeakBaseFee = round(rate.offPeak[band.index] + aboveThreePoundCharge);
  const peakBaseFee = round(offPeakBaseFee + rate.peakAddOn);
  const offPeak = feeIncludingFuel(offPeakBaseFee);
  const peak = feeIncludingFuel(peakBaseFee);
  const peakIncrease = round(peak.total - offPeak.total);
  const season = rateSeason(calculationDate);
  const selected = season === "peak" ? { base: peakBaseFee, ...peak } : { base: offPeakBaseFee, ...offPeak };

  return {
    ...measurementResult,
    billingWeightOz: round(billableOunces, 6),
    billingWeightLb: round(billableOunces / 16, 3),
    fbaSizeTier: tier === "small" ? "小号标准件" : "大号标准件",
    fbaRateKey: rate.key,
    fbaPriceBand: band.label,
    fbaRateSeason: season,
    fbaPeakAddOn: rate.peakAddOn,
    fbaLargeSurcharge: round(aboveThreePoundCharge),
    fbaBaseFee: selected.base,
    fbaFuelSurcharge: selected.fuel,
    offPeakFbaBaseFee: offPeakBaseFee,
    offPeakFuelSurcharge: offPeak.fuel,
    offPeakFbaFee: offPeak.total,
    peakFbaBaseFee: peakBaseFee,
    peakFuelSurcharge: peak.fuel,
    peakFbaFee: peak.total,
    peakFbaIncrease: peakIncrease,
    fbaFee: selected.total,
  };
}

export function calculateProductEconomics(input: ProductCalculationInput): ProductCalculationResult {
  const fba = calculateFbaFee(input);
  const price = input.suggestedPrice;
  const productCostCny = input.productCostCny;
  const commissionRate = input.commissionRate ?? 0.15;
  const exchangeRate = input.exchangeRate ?? 7.2;
  const shippingCost = input.shippingCost ?? 0;
  const result: ProductCalculationResult = { ...fba };

  if (typeof price === "number" && price > 0 && typeof productCostCny === "number" && exchangeRate > 0) {
    const commission = price * commissionRate;
    const costUsd = productCostCny / exchangeRate;
    const calculateProfit = (fee: number) => {
      const amount = price - commission - fee - costUsd - shippingCost;
      return { amount: round(amount), margin: round(amount / price * 100) };
    };
    result.salePrice = round(price);
    result.commissionAmount = round(commission);
    result.productCostUsd = round(costUsd);
    result.shippingCostUsd = round(shippingCost);

    if (typeof fba.fbaFee === "number") {
      const currentProfit = calculateProfit(fba.fbaFee);
      result.profitAmount = currentProfit.amount;
      result.profitMargin = currentProfit.margin;
    }
    if (typeof fba.offPeakFbaFee === "number") {
      const offPeakProfit = calculateProfit(fba.offPeakFbaFee);
      result.offPeakProfitAmount = offPeakProfit.amount;
      result.offPeakProfitMargin = offPeakProfit.margin;
    }
    if (typeof fba.peakFbaFee === "number") {
      const peakProfit = calculateProfit(fba.peakFbaFee);
      result.peakProfitAmount = peakProfit.amount;
      result.peakProfitMargin = peakProfit.margin;
    }
  }
  const quantity = input.inventoryQuantity ?? input.suggestedQuantity;
  if (typeof quantity === "number" && typeof productCostCny === "number") result.inventoryValue = round(quantity * productCostCny);
  return result;
}
