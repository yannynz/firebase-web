# Implementation Log

## Step 1 – Flutter App Review
- Ran an inventory of `../cp6/receipts_ai` to understand domains, providers, and Firebase AI usage.
- Identified `AiService.extractReceipt` as the core image analysis flow using Gemini with a JSON schema for receipt data.
- Confirmed UI expectations from `ScannerPage`: upload image, call extraction, allow manual edits, and present results without persisting to Firestore.

## Step 2 – Web Architecture Sketch
- Keep static hosting with native ES modules served from `public/`.
- Introduce folders under `public/src`: `domain/` (receipt entities and enums), `services/` (Firebase AI adapter), `ui/` (DOM orchestration), and `utils/` (pure helpers).
- Replace the chat UI with an analyzer workflow: select/upload receipt image, trigger Gemini extraction, review editable fields, and copy/download structured data.
- Lean on `firebase-ai` web SDK with response schemas to mirror Flutter's `AiService.extractReceipt`.
- Prefer pure modules for business logic so they can be exercised through Node's built-in `node:test`.

## Step 3 – Implementation & Testing
- Replaced o layout anterior por um fluxo em duas etapas (upload e revisão) em `public/index.html` e `public/styles.css`.
- Criou módulos dedicados: utilitários (`utils/format.js`, `utils/image.js`), domínio (`domain/receiptCategory.js`, `domain/receiptExtraction.js`), serviço de IA (`services/receiptAnalyzer.js`) e controlador de UI (`ui/analyzerController.js`).
- Centralizou modelos generativos em `services/generativeModels.js`, adicionando `assistantChat.js` e `ui/chatController.js` para o novo assistente especializado em Firebase/Gemini.
- Ajustou o `responseSchema` no `receiptAnalyzer` para seguir o formato aceito pela API (remoção de `additionalProperties` e uso de `nullable`), eliminando o erro 400 recebido anteriormente.
- Aplicou parâmetros de geração alinhados à documentação oficial (limite de tokens, temperatura, topP/topK) e reforçou instruções para respostas curtas e contextuais no assistente.
- Incluiu filtro semântico no `chatController` para bloquear perguntas fora do escopo (ex.: receitas culinárias) e retornar orientação amigável ao usuário.
- Evoluiu o schema e o formulário para capturar itens com descrição, quantidade, preços unitário e total, permitindo análises mais ricas e contexto detalhado no assistente.
- Evoluiu o fluxo para aceitar múltiplas imagens: previews em grade, análise sequencial, seleção de recibos para edição e exportação individual ou em lote.
- Ajustou `public/src/main.js` para instanciar os dois controladores e compartilhar o contexto do recibo.
- Ajustou `package.json` para ESM e adicionou suíte de testes (`tests/*.test.js`) cobrindo normalização de dados, categorias e utilitários.
- Validou com `npm test`, garantindo que as treze verificações passaram com sucesso.

## Step 4 – Verificação
- ✅ `npm test` confirma a integridade dos utilitários e do domínio (13 testes executados).
- 🔜 Recomendado rodar `npm start` e validar manualmente o upload, pré-visualização e resultado no navegador.
