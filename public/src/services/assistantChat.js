import { assistantModel } from "./generativeModels.js";

let chatSession = assistantModel.startChat({
  history: [],
});

export function resetAssistantChat() {
  chatSession = assistantModel.startChat({ history: [] });
}

function buildReceiptContext(receiptJson) {
  if (!receiptJson) {
    return null;
  }

  try {
    const data = typeof receiptJson === "string" ? JSON.parse(receiptJson) : receiptJson;
    if (data === null || typeof data !== "object") {
      return null;
    }

    const receipts = Array.isArray(data.receipts)
      ? data.receipts
      : Array.isArray(data)
        ? data
        : [];

    const summarizeItems = (items) => {
      if (!Array.isArray(items) || items.length === 0) {
        return null;
      }
      const parts = items.slice(0, 3).map((entry) => {
        const quantity = Number(entry.quantity) || 0;
        const unit = Number(entry.unitPrice) || 0;
        const total = Number(entry.totalPrice) || quantity * unit;
        const quantityLabel = quantity ? `${quantity}x` : "";
        const priceLabel = unit ? `R$ ${unit.toFixed(2)}` : "";
        const totalLabel = total ? `= R$ ${total.toFixed(2)}` : "";
        return `${entry.description ?? "Item"} ${quantityLabel} ${priceLabel} ${totalLabel}`.trim();
      });
      const summary = parts.join("; ");
      if (items.length > 3) {
        return `${summary}; (+${items.length - 3} item(ns))`;
      }
      return summary;
    };

    const summaries = receipts.slice(0, 5).map((item, index) => {
      const parts = [];
      const label = item.store || item.fileName || `Recibo ${index + 1}`;
      parts.push(`• ${label}`);
      if (typeof item.total === "number") {
        parts.push(`Total: R$ ${item.total.toFixed(2)}`);
      }
      if (item.category) {
        parts.push(`Categoria: ${item.category}`);
      }
      const itemsSummary = summarizeItems(item.items);
      if (itemsSummary) {
        parts.push(`Itens: ${itemsSummary}`);
      }
      return parts.join(" | ");
    });

    const selected = data.selected && typeof data.selected === "object" ? data.selected : null;
    if (selected && !summaries.length) {
      const parts = [];
      const label = selected.store || selected.fileName || "Recibo selecionado";
      parts.push(`• ${label}`);
      if (typeof selected.total === "number") {
        parts.push(`Total: R$ ${selected.total.toFixed(2)}`);
      }
      if (selected.category) {
        parts.push(`Categoria: ${selected.category}`);
      }
      const selectedItemsSummary = summarizeItems(selected.items);
      if (selectedItemsSummary) {
        parts.push(`Itens: ${selectedItemsSummary}`);
      }
      summaries.push(parts.join(" | "));
    }

    if (summaries.length === 0) {
      return null;
    }

    if (selected) {
      summaries.unshift("Recibo selecionado em destaque:");
    } else {
      summaries.unshift("Resumo dos recibos atuais:");
    }

    if (receipts.length > 5) {
      summaries.push(`(+ ${receipts.length - 5} recibo(s) adicional(is))`);
    }

    return summaries.join("\n");
  } catch {
    return `Recibo atual em JSON bruto:\n${receiptJson}`;
  }
}

export function sendAssistantMessage({ question, receiptJson = null }) {
  const trimmed = question.trim();
  if (!trimmed) {
    throw new Error("A pergunta não pode ser vazia.");
  }

  const parts = [];

  const receiptContext = buildReceiptContext(receiptJson);
  if (receiptContext) {
    parts.push([
      "Considere os dados a seguir ao responder.",
      receiptContext,
    ].join("\n"));
  }

  parts.push(trimmed);

  return chatSession.sendMessageStream(parts);
}
