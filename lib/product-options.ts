export const SEASONALITY_OPTIONS = ["强季节性", "弱季节性", "非季节性", "不确定"] as const;

export type SeasonalityOption = (typeof SEASONALITY_OPTIONS)[number];
