import { ReceiptExtraction } from "../domain/receiptExtraction.js";
import { fileToInlineData } from "../utils/image.js";
import { parseJsonCandidate } from "../utils/json.js";
import { receiptModel } from "./generativeModels.js";

const receiptSchema = {
  type: "object",
  properties: {
    store: { type: "string" },
    total: { type: "number" },
    category: {
      type: "string",
      enum: ["alimentacao", "transporte", "lazer", "saude", "contas", "outros"],
    },
    ts: { type: "string" },
    rawDate: { type: "string", nullable: true },
    items: {
      type: "array",
      items: {
        type: "object",
        properties: {
          description: { type: "string" },
          quantity: { type: "number" },
          unitPrice: { type: "number" },
          totalPrice: { type: "number" },
        },
        required: ["description"],
      },
    },
  },
  required: ["store", "total", "category", "ts"],
};

export async function analyzeReceiptImage(file) {
  const imagePart = await fileToInlineData(file);

  const request = {
    contents: [
      {
        role: "user",
        parts: [
          {
            text: [
              "Extraia as informações desta nota fiscal e responda em JSON.",
              "Campos necessários:",
              "- store: nome do estabelecimento (string).",
              "- total: valor total em BRL (number).",
              "- category: uma das opções [alimentacao, transporte, lazer, saude, contas, outros].",
              "- ts: data e hora no formato ISO 8601 com timezone America/Sao_Paulo.",
              "- rawDate: texto opcional mantendo a data como aparece no cupom (apenas a primeira linha, sem quebras extras; use null se não houver data legível).",
              "- items: lista dos produtos/serviços com campos:",
              "  - description (string)",
              "  - quantity (number, pode ser decimal)",
              "  - unitPrice (number)",
              "  - totalPrice (number)",
              "Garanta que os valores monetários estejam em BRL e que a soma dos itens seja coerente com o total.",
            ].join("\n"),
          },
          imagePart,
        ],
      },
    ],
    generationConfig: {
      temperature: 0.1,
      responseMimeType: "application/json",
      responseSchema: receiptSchema,
    },
  };

  try {
    const response = await receiptModel.generateContentStream(request);

    let payload = "";
    for await (const chunk of response.stream) {
      const chunkText = await chunk.text();
      if (chunkText) {
        payload += chunkText;
      }
    }

    const candidate =
      response.response?.candidates?.[0]?.content?.parts
        ?.map((part) => part.text ?? "")
        .join("") ?? "";

    const parsed =
      parseJsonCandidate(payload) ??
      parseJsonCandidate(candidate);

    if (!parsed) {
      console.warn("[ReceiptAnalyzer] Falha ao interpretar retorno do Gemini.", {
        streamPayload: payload,
        candidatePayload: candidate,
      });
      throw new Error("Não foi possível interpretar a resposta da IA.");
    }

    return ReceiptExtraction.fromResponse(parsed);
  } catch (error) {
    if (
      error instanceof Error &&
      (error.message.includes("429") || error.message.includes("Resource exhausted"))
    ) {
      throw new Error(
        "O serviço de análise atingiu o limite de uso. Aguarde alguns instantes e tente novamente.",
      );
    }
    if (error instanceof Error && error.message === "Não foi possível interpretar a resposta da IA.") {
      throw error;
    }
    throw error;
  }
}
