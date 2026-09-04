CREATE TABLE "development_tracks" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "product_id" TEXT NOT NULL,
  "revision" INTEGER NOT NULL,
  "stage" TEXT NOT NULL DEFAULT 'PENDING',
  "resume_stage" TEXT,
  "assignee_id" TEXT,
  "instruction" TEXT,
  "reference_asin" TEXT,
  "target_price" DECIMAL,
  "style_requirement" TEXT,
  "target_quantity" INTEGER,
  "sample_conclusion" TEXT,
  "compliance_conclusion" TEXT,
  "order_number" TEXT,
  "purchase_date" DATETIME,
  "expected_delivery_date" DATETIME,
  "production_note" TEXT,
  "received_quantity" INTEGER,
  "quality_inspection_result" TEXT,
  "shipping_method" TEXT,
  "freight_forwarder" TEXT,
  "tracking_number" TEXT,
  "estimated_warehouse_date" DATETIME,
  "asin" TEXT,
  "listing_url" TEXT,
  "actual_launch_date" DATETIME,
  "actual_first_batch_qty" INTEGER,
  "kpi_monthly_sales_goal" INTEGER,
  "kpi_review_date" DATETIME,
  "latest_sales_qty" INTEGER,
  "kpi_passed" BOOLEAN,
  "hold_reason" TEXT,
  "dropped_reason_category" TEXT,
  "dropped_reason" TEXT,
  "stage_entered_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "started_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "listed_at" DATETIME,
  "frozen_at" DATETIME,
  "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" DATETIME NOT NULL,
  CONSTRAINT "development_tracks_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "products" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "development_tracks_assignee_id_fkey" FOREIGN KEY ("assignee_id") REFERENCES "users" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

CREATE TABLE "development_track_events" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "track_id" TEXT NOT NULL,
  "from_stage" TEXT,
  "to_stage" TEXT NOT NULL,
  "note" TEXT,
  "operator_id" TEXT NOT NULL,
  "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "development_track_events_track_id_fkey" FOREIGN KEY ("track_id") REFERENCES "development_tracks" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "development_track_events_operator_id_fkey" FOREIGN KEY ("operator_id") REFERENCES "users" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "development_tracks_product_id_revision_key" ON "development_tracks"("product_id", "revision");
CREATE INDEX "development_tracks_stage_idx" ON "development_tracks"("stage");
CREATE INDEX "development_tracks_assignee_id_idx" ON "development_tracks"("assignee_id");
CREATE INDEX "development_tracks_frozen_at_idx" ON "development_tracks"("frozen_at");
CREATE INDEX "development_track_events_track_id_created_at_idx" ON "development_track_events"("track_id", "created_at");

-- 已通过的历史选品自动补建“待启动”开发档案，避免功能上线后出现断档。
INSERT INTO "development_tracks" (
  "id", "product_id", "revision", "stage", "assignee_id", "stage_entered_at", "started_at", "created_at", "updated_at"
)
SELECT
  lower(hex(randomblob(16))), "id", "revision", 'PENDING', "submitter_id",
  COALESCE("latest_review_time", "updated_at"), COALESCE("latest_review_time", "updated_at"),
  COALESCE("latest_review_time", "updated_at"), CURRENT_TIMESTAMP
FROM "products"
WHERE "status" = 'approved';

INSERT INTO "development_track_events" (
  "id", "track_id", "from_stage", "to_stage", "note", "operator_id", "created_at"
)
SELECT
  lower(hex(randomblob(16))), tracks."id", NULL, 'PENDING', '系统上线时为历史已通过选品自动补建开发跟踪档案',
  COALESCE(products."reviewer_id", products."submitter_id"), tracks."created_at"
FROM "development_tracks" tracks
JOIN "products" products ON products."id" = tracks."product_id";
