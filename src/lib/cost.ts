export type PricingRow = {
  region: string;
  region_label: string;
  storage_class: string;
  price_per_gb_month: number;
  price_put_per_1k: number;
  price_get_per_1k: number;
  price_transfer_out_per_gb: number;
  min_storage_days: number;
};

export function estimateStorageCost(params: {
  bytes: number;
  pricing: PricingRow;
  retentionDays: number;
  putRequests?: number;
  getRequests?: number;
  transferOutGB?: number;
}) {
  const gb = params.bytes / (1024 * 1024 * 1024);
  const months = Math.max(params.retentionDays, params.pricing.min_storage_days) / 30;
  const storage = gb * params.pricing.price_per_gb_month * months;
  const puts = ((params.putRequests ?? 1) / 1000) * params.pricing.price_put_per_1k;
  const gets = ((params.getRequests ?? 0) / 1000) * params.pricing.price_get_per_1k;
  const transfer = (params.transferOutGB ?? 0) * params.pricing.price_transfer_out_per_gb;
  const total = storage + puts + gets + transfer;
  const monthly = gb * params.pricing.price_per_gb_month;
  return { storage, requests: puts + gets, transfer, total, monthly, gb, months };
}

export function formatUSD(value: number): string {
  if (value < 0.01 && value > 0) return `< $0.01`;
  return new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: value < 1 ? 4 : 2 }).format(value);
}