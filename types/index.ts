export type Role = "admin" | "developer" | "operator";
export type ProductStatus =
  | "draft"
  | "pending_assign"
  | "pending_review"
  | "approved"
  | "rejected"
  | "returned"
  | "redevelop"
  | "objection_pending";
export type Decision = "approved" | "rejected" | "returned" | "redevelop";
export type NoticeStatus = "success" | "failed" | "skipped";
export type Seasonality = "强季节性" | "弱季节性" | "非季节性" | "不确定";
export type DevelopmentStage = "PENDING" | "QUOTING" | "DESIGNING" | "SAMPLING" | "PURCHASING" | "INBOUND" | "READY_TO_SHIP" | "IN_TRANSIT" | "LISTED" | "ON_HOLD" | "DROPPED";

export interface User {
  id: string;
  name: string;
  account: string;
  role: Role;
  feishuUserId?: string;
  isActive: boolean;
  mustChangePassword?: boolean;
  createdAt: string;
}

export interface Attachment {
  id: string;
  name: string;
  size: number;
  type: string;
  attachmentType?: "product_image" | "competitor_screenshot" | "data_screenshot" | "supplier_info" | "design_mockup" | "sample_photo" | "purchase_order" | "shipment_proof" | "listing_photo";
  roundId?: string;
  objectionId?: string;
}

export interface ReviewRound {
  id: string;
  round: number;
  reviewerId: string;
  decision: Decision;
  comment: string;
  createdAt: string;
  updatedAt?: string;
  editCount?: number;
  launchDate?: string;
  firstBatchQuantity?: number;
  marketAnalysis?: string;
  competitivenessAnalysis?: string;
  alternativeSuggestions?: string;
  improvementSuggestions?: string;
}

export interface Objection {
  id: string;
  roundId: string;
  submitterId: string;
  content: string;
  hasObjection: boolean;
  createdAt: string;
}

export interface DevelopmentTrackEvent {
  id: string;
  fromStage?: DevelopmentStage;
  toStage: DevelopmentStage;
  note?: string;
  operatorId: string;
  createdAt: string;
}

export interface DevelopmentTrack {
  id: string;
  productId: string;
  revision: number;
  stage: DevelopmentStage;
  resumeStage?: DevelopmentStage;
  assigneeId?: string;
  instruction?: string;
  referenceAsin?: string;
  targetPrice?: number;
  styleRequirement?: string;
  targetQuantity?: number;
  sampleConclusion?: string;
  complianceConclusion?: string;
  orderNumber?: string;
  purchaseDate?: string;
  expectedDeliveryDate?: string;
  productionNote?: string;
  receivedQuantity?: number;
  qualityInspectionResult?: string;
  shippingMethod?: string;
  freightForwarder?: string;
  trackingNumber?: string;
  estimatedWarehouseDate?: string;
  asin?: string;
  listingUrl?: string;
  actualLaunchDate?: string;
  actualFirstBatchQty?: number;
  kpiMonthlySalesGoal?: number;
  kpiReviewDate?: string;
  latestSalesQty?: number;
  kpiPassed?: boolean;
  holdReason?: string;
  droppedReasonCategory?: string;
  droppedReason?: string;
  stageEnteredAt: string;
  startedAt: string;
  listedAt?: string;
  frozenAt?: string;
  updatedAt: string;
  daysInStage: number;
  slaLimitDays?: number;
  slaState: "normal" | "overdue" | "paused";
  events: DevelopmentTrackEvent[];
}

export interface Product {
  id: string;
  code: string;
  name: string;
  category: string;
  sourceUrl?: string;
  expectedPrice?: number;
  notes?: string;
  competitorLink?: string;
  competitorAsins?: string;
  coreKeyword?: string;
  priceRange?: string;
  topCompetitorLink?: string;
  seasonality?: Seasonality;
  usageScenario?: string;
  iterationPlan?: string;
  targetAudience?: string;
  certification?: string;
  patentStatus?: string;
  trademarkStatus?: string;
  competitorReviewsAnalysis?: string;
  visualUpgradeDirection?: string;
  copyrightCheck?: string;
  troCheck?: string;
  phraseTrademarkCheck?: string;
  packaging?: string;
  supplyChainAdvantage?: string;
  suggestedQuantity?: number;
  suggestedPrice?: number;
  minPrice?: number;
  productCostCny?: number;
  supplierName?: string;
  moq?: number;
  unitPrice?: string;
  productionTime?: string;
  supplierLink?: string;
  supplierRemark?: string;
  lengthCm?: number;
  widthCm?: number;
  heightCm?: number;
  weightG?: number;
  volumetricWeightKg?: number;
  billingWeightLb?: number;
  fbaSizeTier?: string;
  fbaFee?: number;
  commissionRate?: number;
  exchangeRate?: number;
  shippingCost?: number;
  profitMargin?: number;
  profitAmount?: number;
  inventoryQuantity?: number;
  inventoryValue?: number;
  finalDecision?: Decision;
  launchDate?: string;
  rejectionReason?: string;
  firstBatchQuantity?: number;
  marketAnalysis?: string;
  competitivenessAnalysis?: string;
  alternativeSuggestions?: string;
  submitterId: string;
  reviewerId?: string;
  status: ProductStatus;
  revision?: number;
  createdAt?: string;
  submitTime: string;
  assignTime?: string;
  latestReviewTime?: string;
  attachments: Attachment[];
  reviews: ReviewRound[];
  objections: Objection[];
  developmentTracks: DevelopmentTrack[];
}

export interface NoticeLog {
  id: string;
  target: string;
  event: string;
  content: string;
  time: string;
  success: boolean;
  status?: NoticeStatus;
}

export interface AppState {
  users: User[];
  products: Product[];
  notices: NoticeLog[];
}
