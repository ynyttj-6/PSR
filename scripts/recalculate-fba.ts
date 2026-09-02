const fs: typeof import("node:fs") = require("node:fs");
const path: typeof import("node:path") = require("node:path");
const Database = require("better-sqlite3");
const fbaCalculationModule: typeof import("../lib/product-calculations") = require("../lib/product-calculations.ts");

interface ProductRow {
  id: string;
  suggestedPrice: number | null;
  productCostCny: number | null;
  commissionRate: number | null;
  exchangeRate: number | null;
  shippingCost: number | null;
  lengthCm: number | null;
  widthCm: number | null;
  heightCm: number | null;
  weightG: number | null;
  suggestedQuantity: number | null;
  inventoryQuantity: number | null;
}

function numberOrUndefined(value: number | null) {
  return typeof value === "number" ? value : undefined;
}

async function main() {
  if (!process.argv.includes("--apply")) throw new Error("Refusing to update data without --apply.");

  const dataDir = path.resolve(process.env.PSR_DATA_DIR?.trim() || path.join(process.cwd(), "data"));
  const backupDir = path.resolve(process.env.PSR_BACKUP_DIR?.trim() || path.join(process.cwd(), "backups"));
  const databasePath = path.join(dataDir, "psr.db");
  if (!fs.existsSync(databasePath)) throw new Error(`Database not found: ${databasePath}`);

  fs.mkdirSync(backupDir, { recursive: true });
  const timestamp = new Date().toISOString().replaceAll(":", "-").replaceAll(".", "-");
  const backupPath = path.join(backupDir, `pre-fba-2026-recalculation-${timestamp}.db`);
  const db = new Database(databasePath, { fileMustExist: true });

  try {
    await db.backup(backupPath);
    db.pragma("foreign_keys = ON");
    db.pragma("busy_timeout = 5000");

    const products = db.prepare(`
      SELECT
        id,
        suggested_price AS suggestedPrice,
        product_cost_cny AS productCostCny,
        commission_rate AS commissionRate,
        exchange_rate AS exchangeRate,
        shipping_cost AS shippingCost,
        length_cm AS lengthCm,
        width_cm AS widthCm,
        height_cm AS heightCm,
        weight_g AS weightG,
        suggested_quantity AS suggestedQuantity,
        inventory_quantity AS inventoryQuantity
      FROM products
    `).all() as ProductRow[];

    const update = db.prepare(`
      UPDATE products SET
        volumetric_weight_kg = @volumetricWeightKg,
        billing_weight_lb = @billingWeightLb,
        fba_size_tier = @fbaSizeTier,
        fba_fee = @fbaFee,
        profit_amount = @profitAmount,
        profit_margin = @profitMargin,
        inventory_value = @inventoryValue,
        updated_at = @updatedAt
      WHERE id = @id
    `);

    let feeCount = 0;
    const applyUpdates = db.transaction((rows: ProductRow[]) => {
      for (const product of rows) {
        const calculated = fbaCalculationModule.calculateProductEconomics({
          suggestedPrice: numberOrUndefined(product.suggestedPrice),
          productCostCny: numberOrUndefined(product.productCostCny),
          commissionRate: numberOrUndefined(product.commissionRate),
          exchangeRate: numberOrUndefined(product.exchangeRate),
          shippingCost: numberOrUndefined(product.shippingCost),
          lengthCm: numberOrUndefined(product.lengthCm),
          widthCm: numberOrUndefined(product.widthCm),
          heightCm: numberOrUndefined(product.heightCm),
          weightG: numberOrUndefined(product.weightG),
          suggestedQuantity: numberOrUndefined(product.suggestedQuantity),
          inventoryQuantity: numberOrUndefined(product.inventoryQuantity),
        });
        if (typeof calculated.fbaFee === "number") feeCount += 1;
        update.run({
          id: product.id,
          volumetricWeightKg: calculated.volumetricWeightKg ?? null,
          billingWeightLb: calculated.billingWeightLb ?? null,
          fbaSizeTier: calculated.fbaSizeTier ?? null,
          fbaFee: calculated.fbaFee ?? null,
          profitAmount: calculated.profitAmount ?? null,
          profitMargin: calculated.profitMargin ?? null,
          inventoryValue: calculated.inventoryValue ?? null,
          updatedAt: new Date().toISOString(),
        });
      }
    });

    applyUpdates(products);
    console.log(JSON.stringify({ updatedProducts: products.length, productsWithFbaFee: feeCount, backupPath }, null, 2));
  } finally {
    db.close();
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
