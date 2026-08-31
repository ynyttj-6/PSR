-- 将旧版自由文本季节性说明归入新枚举，避免打开历史草稿后无法保存。
UPDATE "products"
SET "seasonality" = '不确定'
WHERE "seasonality" IS NOT NULL
  AND "seasonality" NOT IN ('强季节性', '弱季节性', '非季节性', '不确定');

-- 历史数据若存在重名，保留首条名称，其余用产品编码生成可追溯的唯一名称。
WITH "ranked_products" AS (
  SELECT
    "id",
    ROW_NUMBER() OVER (PARTITION BY "name" ORDER BY "created_at", "id") AS "duplicate_rank"
  FROM "products"
)
UPDATE "products"
SET "name" = "name" || '（重复-' || substr("code", -6) || '）'
WHERE "id" IN (
  SELECT "id" FROM "ranked_products" WHERE "duplicate_rank" > 1
);

CREATE UNIQUE INDEX "products_name_key" ON "products"("name");
