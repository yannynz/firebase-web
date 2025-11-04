import { ReceiptAnalyzerController } from "./ui/analyzerController.js";
import { ReceiptAssistantController } from "./ui/chatController.js";

const elements = {
  analyzerForm: document.getElementById("analyzerForm"),
  imageInput: document.getElementById("imageInput"),
  uploadLabel: document.querySelector(".upload"),
  uploadLabelText: document.getElementById("uploadLabelText"),
  previewWrapper: document.getElementById("previewWrapper"),
  previewList: document.getElementById("previewList"),
  previewCount: document.getElementById("previewCount"),
  clearSelectionBtn: document.getElementById("clearSelectionBtn"),
  analyzeBtn: document.getElementById("analyzeBtn"),
  statusMessage: document.getElementById("statusMessage"),
  resultsSection: document.getElementById("resultsSection"),
  resultsForm: document.getElementById("resultsForm"),
  receiptList: document.getElementById("receiptList"),
  storeInput: document.getElementById("storeInput"),
  addItemBtn: document.getElementById("addItemBtn"),
  itemsTableBody: document.getElementById("itemsTableBody"),
  totalInput: document.getElementById("totalInput"),
  categoryInput: document.getElementById("categoryInput"),
  tsInput: document.getElementById("tsInput"),
  rawDateInput: document.getElementById("rawDateInput"),
  copyResultBtn: document.getElementById("copyResultBtn"),
  downloadResultBtn: document.getElementById("downloadResultBtn"),
  downloadAllBtn: document.getElementById("downloadAllBtn"),
};

const controller = new ReceiptAnalyzerController(elements);
controller.init();

const chatElements = {
  chatForm: document.getElementById("chatForm"),
  chatInput: document.getElementById("chatInput"),
  chatHistory: document.getElementById("chatHistory"),
  chatStatus: document.getElementById("chatStatus"),
  sendBtn: document.getElementById("chatSendBtn"),
  resetChatBtn: document.getElementById("resetChatBtn"),
};

const chatController = new ReceiptAssistantController(chatElements, {
  getReceiptContext: () => controller.getCurrentExtractionJson(),
});
chatController.init();
