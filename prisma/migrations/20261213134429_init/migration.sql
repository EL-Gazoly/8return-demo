-- CreateEnum
CREATE TYPE "OrderStatus" AS ENUM ('processing', 'shipped', 'delivered', 'cancelled');

-- CreateEnum
CREATE TYPE "WithdrawalStatus" AS ENUM ('submitted', 'confirmation_sent');

-- CreateEnum
CREATE TYPE "ReturnStatus" AS ENUM ('return_created', 'received', 'refunded', 'rejected');

-- CreateEnum
CREATE TYPE "WithdrawalChannel" AS ENUM ('online_function');

-- CreateEnum
CREATE TYPE "ReasonCode" AS ENUM ('damaged', 'not_as_described', 'changed_mind', 'wrong_size', 'found_cheaper', 'other');

-- CreateEnum
CREATE TYPE "EntityType" AS ENUM ('withdrawal', 'return');

-- CreateTable
CREATE TABLE "orders" (
    "id" TEXT NOT NULL,
    "order_number" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "customer_name" TEXT NOT NULL,
    "placed_at" TIMESTAMPTZ(3) NOT NULL,
    "delivered_at" TIMESTAMPTZ(3),
    "status" "OrderStatus" NOT NULL,
    "currency" CHAR(3) NOT NULL,
    "total_cents" INTEGER NOT NULL,

    CONSTRAINT "orders_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "order_items" (
    "id" TEXT NOT NULL,
    "order_id" TEXT NOT NULL,
    "sku" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "quantity" INTEGER NOT NULL,
    "price_cents" INTEGER NOT NULL,
    "delivered_at" TIMESTAMPTZ(3),
    "is_digital" BOOLEAN NOT NULL DEFAULT false,
    "digital_consent_at" TIMESTAMPTZ(3),
    "digital_acknowledged_at" TIMESTAMPTZ(3),
    "digital_supply_started_at" TIMESTAMPTZ(3),
    "is_personalised" BOOLEAN NOT NULL DEFAULT false,
    "is_final_sale" BOOLEAN NOT NULL DEFAULT false,
    "final_sale_note" TEXT,

    CONSTRAINT "order_items_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "withdrawals" (
    "id" TEXT NOT NULL,
    "order_id" TEXT NOT NULL,
    "customer_name" TEXT NOT NULL,
    "confirmation_email" TEXT NOT NULL,
    "submitted_at" TIMESTAMPTZ(3) NOT NULL,
    "channel" "WithdrawalChannel" NOT NULL DEFAULT 'online_function',
    "reason_code" "ReasonCode",
    "status" "WithdrawalStatus" NOT NULL DEFAULT 'submitted',
    "confirmation_sent_at" TIMESTAMPTZ(3),
    "confirmation_error" TEXT,
    "locale" TEXT,
    "time_zone" TEXT,

    CONSTRAINT "withdrawals_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "withdrawal_items" (
    "id" TEXT NOT NULL,
    "withdrawal_id" TEXT NOT NULL,
    "order_item_id" TEXT NOT NULL,
    "quantity" INTEGER NOT NULL,

    CONSTRAINT "withdrawal_items_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "returns" (
    "id" TEXT NOT NULL,
    "withdrawal_id" TEXT NOT NULL,
    "status" "ReturnStatus" NOT NULL DEFAULT 'return_created',
    "label_url" TEXT,
    "received_at" TIMESTAMPTZ(3),
    "refunded_at" TIMESTAMPTZ(3),
    "rejection_reason" TEXT,

    CONSTRAINT "returns_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "status_events" (
    "id" TEXT NOT NULL,
    "entity_type" "EntityType" NOT NULL,
    "entity_id" TEXT NOT NULL,
    "order_id" TEXT NOT NULL,
    "from_status" TEXT,
    "to_status" TEXT NOT NULL,
    "actor" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "status_events_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "orders_order_number_key" ON "orders"("order_number");

-- CreateIndex
CREATE INDEX "orders_email_idx" ON "orders"("email");

-- CreateIndex
CREATE INDEX "order_items_order_id_idx" ON "order_items"("order_id");

-- CreateIndex
CREATE INDEX "withdrawals_order_id_idx" ON "withdrawals"("order_id");

-- CreateIndex
CREATE INDEX "withdrawals_submitted_at_idx" ON "withdrawals"("submitted_at");

-- CreateIndex
CREATE INDEX "withdrawal_items_order_item_id_idx" ON "withdrawal_items"("order_item_id");

-- CreateIndex
CREATE UNIQUE INDEX "withdrawal_items_withdrawal_id_order_item_id_key" ON "withdrawal_items"("withdrawal_id", "order_item_id");

-- CreateIndex
CREATE UNIQUE INDEX "returns_withdrawal_id_key" ON "returns"("withdrawal_id");

-- CreateIndex
CREATE INDEX "status_events_order_id_created_at_idx" ON "status_events"("order_id", "created_at");

-- CreateIndex
CREATE INDEX "status_events_entity_type_entity_id_idx" ON "status_events"("entity_type", "entity_id");

-- AddForeignKey
ALTER TABLE "order_items" ADD CONSTRAINT "order_items_order_id_fkey" FOREIGN KEY ("order_id") REFERENCES "orders"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "withdrawals" ADD CONSTRAINT "withdrawals_order_id_fkey" FOREIGN KEY ("order_id") REFERENCES "orders"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "withdrawal_items" ADD CONSTRAINT "withdrawal_items_withdrawal_id_fkey" FOREIGN KEY ("withdrawal_id") REFERENCES "withdrawals"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "withdrawal_items" ADD CONSTRAINT "withdrawal_items_order_item_id_fkey" FOREIGN KEY ("order_item_id") REFERENCES "order_items"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "returns" ADD CONSTRAINT "returns_withdrawal_id_fkey" FOREIGN KEY ("withdrawal_id") REFERENCES "withdrawals"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Data-integrity guards that encode business rules at the database level.
ALTER TABLE "order_items" ADD CONSTRAINT "order_items_quantity_positive" CHECK ("quantity" > 0);
ALTER TABLE "withdrawal_items" ADD CONSTRAINT "withdrawal_items_quantity_positive" CHECK ("quantity" > 0);
-- A rejected return must always carry a (non-blank) reason.
ALTER TABLE "returns" ADD CONSTRAINT "returns_rejection_reason_required"
  CHECK ("status" <> 'rejected' OR ("rejection_reason" IS NOT NULL AND length(btrim("rejection_reason")) > 0));
