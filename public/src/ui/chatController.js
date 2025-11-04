import { sendAssistantMessage, resetAssistantChat } from "../services/assistantChat.js";

export class ReceiptAssistantController {
  constructor(elements, dependencies = {}) {
    this.elements = elements;
    this.dependencies = {
      sendMessage: dependencies.sendMessage ?? sendAssistantMessage,
      resetChat: dependencies.resetChat ?? resetAssistantChat,
      getReceiptContext: dependencies.getReceiptContext ?? (() => null),
    };

    this.state = {
      busy: false,
    };
  }

  init() {
    this.#bindEvents();
    this.#setStatus("Faça perguntas sobre a análise de recibos, Firebase ou Gemini.");
  }

  #bindEvents() {
    const { chatForm, chatInput, resetChatBtn } = this.elements;

    chatForm.addEventListener("submit", (event) => this.#handleSubmit(event));
    chatInput.addEventListener("keydown", (event) => this.#handleKeydown(event));
    resetChatBtn.addEventListener("click", () => this.#handleReset());
  }

  async #handleSubmit(event) {
    event.preventDefault();
    if (this.state.busy) {
      return;
    }

    const question = this.elements.chatInput.value.trim();
    if (!question) {
      this.#setStatus("Digite uma pergunta antes de enviar.", "error");
      return;
    }

    const receiptContext = this.dependencies.getReceiptContext();
    if (!this.#isRelevantQuestion(question, receiptContext)) {
      this.#appendMessage(question, "user");
      this.elements.chatInput.value = "";
      const guidance = this.#buildOutOfScopeResponse();
      this.#appendMessage(guidance, "assistant");
      this.#setStatus("Foque em dúvidas sobre análise de recibos, Firebase ou Gemini.", "success");
      this.elements.chatInput.focus();
      return;
    }

    this.state.busy = true;
    this.elements.sendBtn.disabled = true;
    this.#setStatus("Buscando resposta com o assistente Gemini...");

    this.#appendMessage(question, "user");
    this.elements.chatInput.value = "";
    const assistantMessage = this.#appendMessage("", "assistant");

    try {
      const result = await this.dependencies.sendMessage({
        question,
        receiptJson: receiptContext,
      });

      let fullText = "";
      for await (const chunk of result.stream) {
        const chunkText = await chunk.text();
        if (chunkText) {
          fullText += chunkText;
          assistantMessage.textContent = fullText;
          this.#scrollHistoryToEnd();
        }
      }

      if (!fullText) {
        const fallback =
          result.response?.candidates?.[0]?.content?.parts?.map((part) => part.text).join("") ?? "";
        assistantMessage.textContent = fallback || "(sem resposta disponível)";
      }

      this.#setStatus("Pronto! Faça outra pergunta quando quiser.", "success");
    } catch (error) {
      const message =
        error?.message ||
        "Não foi possível obter uma resposta agora. Tente novamente em instantes.";
      assistantMessage.textContent = `Erro: ${message}`;
      this.#setStatus(message, "error");
    } finally {
      this.state.busy = false;
      this.elements.sendBtn.disabled = false;
      this.elements.chatInput.focus();
    }
  }

  #handleKeydown(event) {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      this.elements.sendBtn.click();
    }
  }

  #handleReset() {
    this.dependencies.resetChat();
    this.elements.chatHistory.innerHTML = "";
    this.#setStatus("Nova conversa iniciada.");
    this.elements.chatInput.value = "";
    this.elements.chatInput.focus();
  }

  #appendMessage(message, role) {
    const wrapper = document.createElement("div");
    wrapper.className = role === "user" ? "assistant__message assistant__message--user" : "assistant__message assistant__message--assistant";

    const bubble = document.createElement("p");
    bubble.textContent = message;

    wrapper.appendChild(bubble);
    this.elements.chatHistory.appendChild(wrapper);
    this.#scrollHistoryToEnd();

    return bubble;
  }

  #scrollHistoryToEnd() {
    const { chatHistory } = this.elements;
    chatHistory.scrollTop = chatHistory.scrollHeight;
  }

  #isRelevantQuestion(question, receiptJson) {
    const normalized = question
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/ç/g, "c");
    const keywords = [
      "recibo",
      "nota",
      "cupom",
      "gastos",
      "gasto",
      "despesa",
      "categoria",
      "produto",
      "item",
      "produto principal",
      "firebase",
      "gemini",
      "ai",
      "armazenamento",
      "análise",
      "imagem",
      "upload",
      "json",
      "configuração",
    ];

    if (keywords.some((keyword) => normalized.includes(keyword))) {
      return true;
    }

    if (receiptJson && normalized.includes("contexto")) {
      return true;
    }

    return false;
  }

  #buildOutOfScopeResponse() {
    return [
      "Consigo ajudar apenas com dúvidas sobre análise de recibos, Firebase ou Gemini neste app.",
      "Reformule a pergunta citando o que você deseja fazer com os dados do recibo ou com a integração.",
    ].join(" ");
  }

  #setStatus(message, variant = "neutral") {
    const { chatStatus } = this.elements;
    chatStatus.textContent = message;
    chatStatus.classList.remove("status--error", "status--success");

    if (variant === "error") {
      chatStatus.classList.add("status--error");
    } else if (variant === "success") {
      chatStatus.classList.add("status--success");
    }
  }
}
