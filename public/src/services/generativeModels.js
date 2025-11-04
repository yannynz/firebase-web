import { getAI, getGenerativeModel, GoogleAIBackend } from "https://www.gstatic.com/firebasejs/12.4.0/firebase-ai.js";
import { app } from "/firebaseConfig.js";

const ai = getAI(app, { backend: new GoogleAIBackend() });

export const receiptModel = getGenerativeModel(ai, {
  model: "gemini-2.0-flash",
  systemInstruction:
    "Você analisa recibos brasileiros e retorna os campos solicitados seguindo o schema fornecido.",
});

const assistantGenerationConfig = {
  maxOutputTokens: 180,
  temperature: 0.2,
  topP: 0.8,
  topK: 32,
  responseMimeType: "text/plain",
};

export const assistantModel = getGenerativeModel(ai, {
  model: "gemini-2.0-flash",
  systemInstruction: [
    "Você é um consultor especialista em automação de recibos com Firebase e Gemini.",
    "Ajude com dúvidas sobre captura da imagem, análise de notas fiscais, boas práticas e limitações.",
    "Responda apenas a dúvidas relacionadas ao app de análise de recibos, armazenamento e uso das informações extraídas.",
    "Se o pedido fugir desse escopo, explique educadamente que não pode ajudar e indique que o usuário reformule a pergunta.",
    "Mantenha as respostas concisas (até três frases curtas) e em português brasileiro claro.",
  ].join(" "),
  generationConfig: assistantGenerationConfig,
});
