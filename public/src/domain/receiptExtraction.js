import { normalizeCategory } from './receiptCategory.js';
import { toDecimal } from '../utils/format.js';

function parseTimestamp(value) {
  if (!value) {
    return new Date();
  }

  if (value instanceof Date) {
    return Number.isNaN(value.getTime()) ? new Date() : value;
  }

  if (typeof value === 'number') {
    const fromMillis = new Date(value);
    return Number.isNaN(fromMillis.getTime()) ? new Date() : fromMillis;
  }

  const parsed = new Date(String(value));
  return Number.isNaN(parsed.getTime()) ? new Date() : parsed;
}

function sanitizeStore(value) {
  if (typeof value !== 'string') {
    return '';
  }

  return value.trim();
}

function sanitizeRawDate(value) {
  if (typeof value !== 'string') {
    return null;
  }

  const trimmed = value.trim();
  return trimmed.length === 0 ? null : trimmed;
}

function sanitizeItemDescription(value) {
  if (typeof value !== 'string') {
    return '';
  }

  return value.trim();
}

function sanitizeQuantity(value) {
  if (typeof value === 'number' && Number.isFinite(value)) {
    return value;
  }
  return toDecimal(value) || 0;
}

function sanitizeItems(items) {
  if (!Array.isArray(items)) {
    return [];
  }

  return items
    .map((item) => {
      const description = sanitizeItemDescription(
        item?.description ?? item?.name ?? item?.product ?? '',
      );
      const quantity = sanitizeQuantity(item?.quantity ?? 1);
      const unitPrice = toDecimal(item?.unitPrice ?? item?.price ?? item?.unit_price ?? 0);
      const totalPrice = toDecimal(
        item?.totalPrice ?? item?.total ?? item?.amount ?? quantity * unitPrice,
      );

      const normalizedTotal =
        totalPrice > 0 ? totalPrice : quantity > 0 && unitPrice > 0 ? quantity * unitPrice : 0;
      const normalizedUnit =
        unitPrice > 0
          ? unitPrice
          : quantity > 0 && normalizedTotal > 0
            ? normalizedTotal / quantity
            : 0;

      return Object.freeze({
        description,
        quantity: quantity > 0 ? quantity : 1,
        unitPrice: Number(normalizedUnit.toFixed(2)),
        totalPrice: Number(normalizedTotal.toFixed(2)),
      });
    })
    .filter((item) => item !== null);
}

export class ReceiptExtraction {
  constructor({ store, total, category, ts, rawDate, items }) {
    this.store = sanitizeStore(store);
    this.total = Number.isFinite(total) ? total : 0;
    this.category = normalizeCategory(category);
    this.ts = parseTimestamp(ts);
    this.rawDate = sanitizeRawDate(rawDate);
    this.items = sanitizeItems(items);
    Object.freeze(this);
  }

  static empty() {
    return new ReceiptExtraction({
      store: '',
      total: 0,
      category: 'outros',
      ts: new Date(),
      rawDate: null,
      items: [],
    });
  }

  static fromResponse(payload) {
    const candidate = typeof payload === 'object' && payload !== null ? payload : {};
    return new ReceiptExtraction({
      store: candidate.store ?? '',
      total: toDecimal(candidate.total),
      category: candidate.category ?? 'outros',
      ts: candidate.ts ?? new Date(),
      rawDate: candidate.rawDate ?? null,
      items: sanitizeItems(candidate.items ?? candidate.products ?? []),
    });
  }

  withUpdates(partial) {
    const nextStore = partial.store !== undefined ? sanitizeStore(partial.store) : this.store;
    const nextTotal =
        partial.total !== undefined && Number.isFinite(partial.total)
          ? partial.total
          : this.total;
    const nextCategory =
        partial.category !== undefined ? normalizeCategory(partial.category) : this.category;
    const nextTs = partial.ts !== undefined ? parseTimestamp(partial.ts) : this.ts;
    const nextRawDate =
        partial.rawDate !== undefined ? sanitizeRawDate(partial.rawDate) : this.rawDate;
    const nextItems =
        partial.items !== undefined ? sanitizeItems(partial.items) : this.items;

    return new ReceiptExtraction({
      store: nextStore,
      total: nextTotal,
      category: nextCategory,
      ts: nextTs,
      rawDate: nextRawDate,
      items: nextItems,
    });
  }

  toJSON() {
    return {
      store: this.store,
      total: Number(this.total.toFixed(2)),
      category: this.category,
      ts: this.ts.toISOString(),
      rawDate: this.rawDate,
      items: this.items.map((item) => ({
        description: item.description,
        quantity: Number(item.quantity),
        unitPrice: Number(item.unitPrice.toFixed(2)),
        totalPrice: Number(item.totalPrice.toFixed(2)),
      })),
    };
  }
}
