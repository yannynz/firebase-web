import { getAI, getGenerativeModel, GoogleAIBackend } from "https://www.gstatic.com/firebasejs/12.4.0/firebase-ai.js";
import { app } from "/firebaseConfig.js";

// Inicializa

const ai = getAI(app, { backend: new GoogleAIBackend() });
const model = getGenerativeModel(ai, { 
  model: "gemini-2.0-flash",
  systemInstruction: "Você é um assistente prestativo e amigável. Responda sempre em português brasileiro de forma clara e concisa."
});

// Inicializa o chat com histórico
let chat = model.startChat({
  history: [],
});

// Utilitários
const $ = (s) => document.querySelector(s);
const chatHistory = $("#chatHistory");
const userInput = $("#userInput");
const sendBtn = $("#sendBtn");
const imageInput = $("#imageInput");
const imageBtn = $("#imageBtn");
const clearBtn = $("#clearBtn");

let selectedImage = null;

// Preview da imagem selecionada
imageInput.addEventListener("change", (e) => {
  const file = e.target.files[0];
  if (file && file.type.startsWith("image/")) {
    selectedImage = file;
    imageBtn.textContent = "📷 (" + file.name + ")";
    imageBtn.style.background = "#34C759";
  }
});

imageBtn.addEventListener("click", () => {
  imageInput.click();
});

function addMessage(text, isUser, imageUrl = null) {
  const messageDiv = document.createElement("div");
  messageDiv.className = isUser ? "user-message" : "ai-message";
  
  if (imageUrl) {
    const img = document.createElement("img");
    img.src = imageUrl;
    img.style.maxWidth = "200px";
    img.style.borderRadius = "8px";
    img.style.marginBottom = "8px";
    img.style.display = "block";
    messageDiv.appendChild(img);
  }
  
  const textSpan = document.createElement("span");
  textSpan.textContent = text;
  messageDiv.appendChild(textSpan);
  
  chatHistory.appendChild(messageDiv);
  chatHistory.scrollTop = chatHistory.scrollHeight;
}

// Função para converter arquivo para base64
async function fileToGenerativePart(file) {
  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      resolve({
        inlineData: {
          data: reader.result.split(',')[1],
          mimeType: file.type
        }
      });
    };
    reader.readAsDataURL(file);
  });
}

// Botão para limpar chat
clearBtn.addEventListener("click", () => {
  chatHistory.innerHTML = "";
  chat = model.startChat({ history: [] });
  selectedImage = null;
  imageBtn.textContent = "📷 Imagem";
  imageBtn.style.background = "#007AFF";
  addMessage("Chat reiniciado! Como posso ajudar?", false);
});

// Handler do botão
sendBtn.addEventListener("click", async () => {
  const prompt = userInput.value.trim();
  
  if (!prompt && !selectedImage) return;
  
  const imageUrl = selectedImage ? URL.createObjectURL(selectedImage) : null;
  addMessage(prompt || "Analise esta imagem", true, imageUrl);
  
  const imageToSend = selectedImage;
  userInput.value = "";
  selectedImage = null;
  imageBtn.textContent = "📷 Imagem";
  imageBtn.style.background = "#007AFF";
  sendBtn.disabled = true;
  imageBtn.disabled = true;
  
  // Cria elemento de mensagem para streaming
  const messageDiv = document.createElement("div");
  messageDiv.className = "ai-message";
  const textSpan = document.createElement("span");
  messageDiv.appendChild(textSpan);
  chatHistory.appendChild(messageDiv);
  
  try {
    let result;
    if (imageToSend) {
      const imagePart = await fileToGenerativePart(imageToSend);
      result = await chat.sendMessageStream([prompt || "Descreva esta imagem", imagePart]);
    } else {
      result = await chat.sendMessageStream(prompt);
    }
    
    // Streaming de resposta
    let fullText = "";
    for await (const chunk of result.stream) {
      const chunkText = await chunk.text();
      fullText += chunkText;
      textSpan.textContent = fullText;
      chatHistory.scrollTop = chatHistory.scrollHeight;
    }
    
    if (!fullText) {
      textSpan.textContent = "(resposta vazia)";
    }
  } catch (err) {
    textSpan.textContent = "Erro: " + (err?.message || err);
    textSpan.style.color = "#FF3B30";
  } finally {
    sendBtn.disabled = false;
    imageBtn.disabled = false;
    userInput.focus();
  }
});

// Permitir enviar com Enter
userInput.addEventListener("keypress", (e) => {
  if (e.key === "Enter" && !e.shiftKey) {
    e.preventDefault();
    sendBtn.click();
  }
});
