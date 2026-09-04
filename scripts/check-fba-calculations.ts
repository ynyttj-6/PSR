const fbaAssert: typeof import("node:assert/strict") = require("node:assert/strict");
const calculationModule: typeof import("../lib/product-calculations") = require("../lib/product-calculations.ts");
const { calculateFbaFee, calculateProductEconomics } = calculationModule;

const GRAMS_PER_OUNCE = 28.349523125;

function check(
  name: string,
  input: Parameters<typeof calculateFbaFee>[0],
  expected: Partial<ReturnType<typeof calculateFbaFee>>,
) {
  const actual = calculateFbaFee(input);
  for (const [key, expectedValue] of Object.entries(expected)) {
    fbaAssert.deepEqual(actual[key as keyof typeof actual], expectedValue, `${name}: ${key}`);
  }
}

check("工作簿示例 1：小号、低价、淡季", {
  suggestedPrice: 9.99,
  lengthCm: 15,
  widthCm: 10,
  heightCm: 0.5,
  weightG: 50,
  calculationDate: "2026-09-01",
}, {
  longestCm: 15,
  medianCm: 10,
  shortestCm: 0.5,
  actualWeightOz: 1.763698,
  dimensionalWeightOz: 0.526824,
  billingWeightOz: 1.763698,
  fbaSizeTier: "小号标准件",
  fbaRateKey: "SS02",
  fbaPriceBand: "<$10",
  fbaRateSeason: "off_peak",
  fbaPeakAddOn: 0.19,
  fbaBaseFee: 2.43,
  fbaFuelSurcharge: 0.09,
  offPeakFbaBaseFee: 2.43,
  offPeakFuelSurcharge: 0.09,
  offPeakFbaFee: 2.52,
  peakFbaBaseFee: 2.62,
  peakFuelSurcharge: 0.09,
  fbaFee: 2.52,
  peakFbaFee: 2.71,
  peakFbaIncrease: 0.19,
});

check("工作簿示例 2：大号、中价、体积重、淡季", {
  suggestedPrice: 12.99,
  lengthCm: 25,
  widthCm: 18,
  heightCm: 4,
  weightG: 300,
  calculationDate: "2026-09-01",
}, {
  actualWeightOz: 10.582189,
  dimensionalWeightOz: 12.643769,
  billingWeightOz: 12.643769,
  volumetricWeightKg: 0.358,
  billingWeightLb: 0.79,
  fbaRateKey: "LS16",
  fbaPeakAddOn: 0.29,
  fbaBaseFee: 4.60,
  fbaFuelSurcharge: 0.16,
  fbaFee: 4.76,
  peakFbaBaseFee: 4.89,
  peakFuelSurcharge: 0.17,
  peakFbaFee: 5.06,
  peakFbaIncrease: 0.30,
});

check("工作簿示例 3：大号、高价、淡季", {
  suggestedPrice: 55,
  lengthCm: 30,
  widthCm: 20,
  heightCm: 5,
  weightG: 500,
  calculationDate: "2026-09-01",
}, {
  fbaRateKey: "LS24",
  fbaPriceBand: ">$50",
  fbaFee: 5.88,
  peakFbaFee: 6.20,
});

check("旺季开始日切换费率", {
  suggestedPrice: 12.99,
  lengthCm: 25,
  widthCm: 18,
  heightCm: 4,
  weightG: 300,
  calculationDate: "2026-10-15",
}, {
  fbaRateSeason: "peak",
  fbaBaseFee: 4.89,
  fbaFuelSurcharge: 0.17,
  fbaFee: 5.06,
});

check("售价 $10 属于中间档", {
  suggestedPrice: 10,
  lengthCm: 15,
  widthCm: 10,
  heightCm: 0.5,
  weightG: 50,
  calculationDate: "2026-09-01",
}, {
  fbaPriceBand: "$10–$50",
  fbaBaseFee: 3.32,
  fbaFee: 3.44,
});

check("售价 $50 属于中间档", {
  suggestedPrice: 50,
  lengthCm: 15,
  widthCm: 10,
  heightCm: 0.5,
  weightG: 50,
  calculationDate: "2026-09-01",
}, {
  fbaPriceBand: "$10–$50",
  fbaBaseFee: 3.32,
  fbaFee: 3.44,
});

check("大号超过 3lb 后每 4oz 或不足 4oz 加收 $0.08", {
  suggestedPrice: 20,
  lengthCm: 25,
  widthCm: 20,
  heightCm: 4,
  weightG: 50 * GRAMS_PER_OUNCE,
  calculationDate: "2026-09-01",
}, {
  fbaRateKey: "LSGT3",
  billingWeightLb: 3.125,
  fbaLargeSurcharge: 0.08,
  fbaBaseFee: 7.05,
  fbaFuelSurcharge: 0.25,
  fbaFee: 7.30,
  peakFbaFee: 7.86,
});

check("小号标准件只按实重，不采用更大的体积重", {
  suggestedPrice: 20,
  lengthCm: 38.10,
  widthCm: 30.48,
  heightCm: 1.905,
  weightG: GRAMS_PER_OUNCE,
  calculationDate: "2026-09-01",
}, {
  fbaSizeTier: "小号标准件",
  fbaRateKey: "SS02",
  billingWeightLb: 0.063,
});

check("小号重量上限按 16oz 判定，不把克数常量误当盎司", {
  suggestedPrice: 20,
  lengthCm: 15,
  widthCm: 10,
  heightCm: 0.5,
  weightG: 500,
  calculationDate: "2026-09-01",
}, {
  fbaSizeTier: "大号标准件",
  fbaRateKey: "LS20",
  actualWeightOz: 17.636981,
});

check("超出标准件范围时不虚构配送费", {
  suggestedPrice: 20,
  lengthCm: 46,
  widthCm: 20,
  heightCm: 4,
  weightG: 500,
  calculationDate: "2026-09-01",
}, {
  fbaSizeTier: "超出标准件范围",
  fbaFee: undefined,
  billingWeightLb: undefined,
});

const economics = calculateProductEconomics({
  suggestedPrice: 12.99,
  productCostCny: 18,
  commissionRate: 0.15,
  exchangeRate: 7.2,
  shippingCost: 1.2,
  lengthCm: 25,
  widthCm: 18,
  heightCm: 4,
  weightG: 300,
  inventoryQuantity: 100,
  calculationDate: "2026-09-01",
});
fbaAssert.deepEqual({
  commissionAmount: economics.commissionAmount,
  productCostUsd: economics.productCostUsd,
  offPeakProfitAmount: economics.offPeakProfitAmount,
  offPeakProfitMargin: economics.offPeakProfitMargin,
  peakProfitAmount: economics.peakProfitAmount,
  peakProfitMargin: economics.peakProfitMargin,
  inventoryValue: economics.inventoryValue,
}, {
  commissionAmount: 1.95,
  productCostUsd: 2.5,
  offPeakProfitAmount: 2.58,
  offPeakProfitMargin: 19.87,
  peakProfitAmount: 2.28,
  peakProfitMargin: 17.56,
  inventoryValue: 1800,
}, "淡旺季利润核算明细");

console.log("FBA 2026 calculation checks passed (11 scenarios).");
