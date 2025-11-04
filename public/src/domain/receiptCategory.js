export const RECEIPT_CATEGORIES = [
  { id: 'alimentacao', label: 'Alimentação' },
  { id: 'transporte', label: 'Transporte' },
  { id: 'lazer', label: 'Lazer' },
  { id: 'saude', label: 'Saúde' },
  { id: 'contas', label: 'Contas' },
  { id: 'outros', label: 'Outros' },
];

const categoryIds = new Set(RECEIPT_CATEGORIES.map((item) => item.id));

export function normalizeCategory(raw) {
  if (typeof raw !== 'string') {
    return 'outros';
  }

  const formatted = raw.trim().toLowerCase();
  if (categoryIds.has(formatted)) {
    return formatted;
  }

  return 'outros';
}

export function getCategoryLabel(id) {
  const normalized = normalizeCategory(id);
  const found = RECEIPT_CATEGORIES.find((item) => item.id === normalized);
  return found ? found.label : 'Outros';
}
