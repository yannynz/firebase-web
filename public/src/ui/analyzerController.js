import { analyzeReceiptImage } from "../services/receiptAnalyzer.js";
import { RECEIPT_CATEGORIES } from "../domain/receiptCategory.js";
import { dateToInputValue, inputValueToDate, toDecimal } from "../utils/format.js";

const STATUS_LABEL = {
  queued: "Aguardando análise",
  processing: "Processando...",
  ready: "Pronto",
  error: "Falha na análise",
};

export class ReceiptAnalyzerController {
  constructor(elements, dependencies = {}) {
    this.elements = elements;
    this.dependencies = {
      analyzeReceipt: dependencies.analyzeReceipt ?? analyzeReceiptImage,
    };

    this.state = {
      items: [],
      selectedId: null,
      busy: false,
    };
  }

  getCurrentExtractionJson() {
    const extracted = this.state.items
      .filter((item) => item.extraction)
      .map((item, index) => ({
        id: item.id,
        fileName: item.file?.name ?? `recibo-${index + 1}.jpg`,
        ...item.extraction.toJSON(),
      }));

    if (extracted.length === 0) {
      return null;
    }

    const selectedItem = this.#getSelectedItem();
    const payload = {
      receipts: extracted,
      selected:
        selectedItem?.extraction != null
          ? {
              id: selectedItem.id,
              fileName: selectedItem.file?.name ?? "recibo-selecionado.jpg",
              ...selectedItem.extraction.toJSON(),
            }
          : null,
    };

    return JSON.stringify(payload, null, 2);
  }

  init() {
    this.#populateCategories();
    this.#bindEvents();
    this.#updateAnalyzeButton();
    this.#setStatus("Selecione uma ou mais imagens de recibo para começar.");
  }

  #bindEvents() {
    const {
      analyzerForm,
      imageInput,
      uploadLabel,
      clearSelectionBtn,
      previewList,
      resultsForm,
      copyResultBtn,
      downloadResultBtn,
      downloadAllBtn,
      addItemBtn,
      itemsTableBody,
    } = this.elements;

    analyzerForm.addEventListener("submit", (event) => this.#handleAnalyze(event));
    imageInput.addEventListener("change", (event) => {
      const files = Array.from(event.target.files ?? []);
      this.#handleIncomingFiles(files);
      imageInput.value = "";
    });

    clearSelectionBtn.addEventListener("click", () => this.#clearAll());

    const dropTarget = uploadLabel;
    dropTarget.addEventListener("dragover", (event) => {
      event.preventDefault();
      dropTarget.classList.add("upload--dragging");
    });

    dropTarget.addEventListener("dragleave", () => {
      dropTarget.classList.remove("upload--dragging");
    });

    dropTarget.addEventListener("drop", (event) => {
      event.preventDefault();
      dropTarget.classList.remove("upload--dragging");
      const files = Array.from(event.dataTransfer?.files ?? []);
      this.#handleIncomingFiles(files);
    });

    previewList.addEventListener("click", (event) => {
      const target = event.target;
      const itemElement = target.closest("[data-receipt-id]");
      if (!itemElement) {
        return;
      }

      const { receiptId } = itemElement.dataset;
      if (target.closest("[data-action='remove']")) {
        this.#removeItem(receiptId);
      } else {
        this.#selectItem(receiptId);
      }
    });

    const { receiptList } = this.elements;
    receiptList.addEventListener("click", (event) => {
      const itemElement = event.target.closest("[data-receipt-id]");
      if (!itemElement) {
        return;
      }
      this.#selectItem(itemElement.dataset.receiptId);
    });

    resultsForm.addEventListener("input", (event) => this.#handleResultChange(event));
    addItemBtn.addEventListener("click", () => this.#addItem());
    itemsTableBody.addEventListener("input", (event) => this.#handleItemInput(event));
    itemsTableBody.addEventListener("click", (event) => this.#handleItemClick(event));

    copyResultBtn.addEventListener("click", () => this.#copySelected());
    downloadResultBtn.addEventListener("click", () => this.#downloadSelected());
    downloadAllBtn.addEventListener("click", () => this.#downloadAll());
  }

  #populateCategories() {
    const { categoryInput } = this.elements;
    categoryInput.innerHTML = "";

    for (const { id, label } of RECEIPT_CATEGORIES) {
      const option = document.createElement("option");
      option.value = id;
      option.textContent = label;
      categoryInput.appendChild(option);
    }
  }

  #handleIncomingFiles(files) {
    if (!files.length) {
      return;
    }

    const validFiles = files.filter((file) => file.type?.startsWith("image/"));
    const rejected = files.length - validFiles.length;
    if (rejected > 0) {
      this.#setStatus("Alguns arquivos foram ignorados por não serem imagens.", "error");
    }

    if (!validFiles.length) {
      return;
    }

    const newItems = validFiles.map((file) => ({
      id: crypto.randomUUID?.() ?? `${Date.now()}-${Math.random()}`,
      file,
      previewUrl: URL.createObjectURL(file),
      status: "queued",
      extraction: null,
      errorMessage: null,
    }));

    this.state = {
      ...this.state,
      items: [...this.state.items, ...newItems],
    };

    this.#renderPreviewList();
    this.#updateAnalyzeButton();
    this.#setStatus(
      `${newItems.length} recibo(s) adicionados. Clique em “Extrair dados” para iniciar a análise.`,
    );

    if (!this.state.selectedId && this.state.items.length > 0) {
      this.#selectItem(this.state.items[0].id);
    }
  }

  async #handleAnalyze(event) {
    event.preventDefault();
    if (this.state.busy || this.state.items.length === 0) {
      return;
    }

    this.#setBusy(true);
    this.#setStatus("Analisando recibos com Gemini. Isso pode levar alguns instantes...");

    for (const item of this.state.items) {
      this.#updateItem(item.id, { status: "processing", errorMessage: null });
      this.#renderPreviewList();

      try {
        const extraction = await this.dependencies.analyzeReceipt(item.file);
        this.#updateItem(item.id, { extraction, status: "ready" });
        this.#setStatus(`Recibo “${item.file?.name ?? item.id}” analisado com sucesso.`, "success");
        if (!this.state.selectedId) {
          this.#selectItem(item.id);
        }
      } catch (error) {
        const message =
          error?.message ||
          "Não foi possível analisar a imagem. Ajuste a foto ou tente novamente.";
        this.#updateItem(item.id, { extraction: null, status: "error", errorMessage: message });
        this.#setStatus(message, "error");
      }

      this.#renderPreviewList();
      this.#renderResultsList();
      if (this.state.selectedId === item.id) {
        this.#renderSelectedExtraction();
      }
    }

    this.#setBusy(false);
    this.#updateAnalyzeButton();
    this.#renderResultsList();
    this.#renderSelectedExtraction();
    this.#toggleResultsSection();

    const successful = this.state.items.filter((item) => item.status === "ready").length;
    if (successful > 0) {
      this.#setStatus(`Análise concluída para ${successful} recibo(s).`, "success");
    }
  }

  #removeItem(id) {
    const item = this.state.items.find((candidate) => candidate.id === id);
    if (!item) {
      return;
    }

    if (item.previewUrl) {
      URL.revokeObjectURL(item.previewUrl);
    }

    const items = this.state.items.filter((candidate) => candidate.id !== id);
    const selectedId = this.state.selectedId === id ? null : this.state.selectedId;

    this.state = {
      ...this.state,
      items,
      selectedId,
    };

    if (!selectedId && items.length > 0) {
      const firstReady = items.find((candidate) => candidate.extraction);
      this.state.selectedId = (firstReady ?? items[0]).id;
    }

    this.#renderPreviewList();
    this.#renderResultsList();
    this.#renderSelectedExtraction();
    this.#toggleResultsSection();
    this.#updateAnalyzeButton();

    if (items.length === 0) {
      this.#setStatus("Selecione novas imagens para continuar.");
    }
  }

  #clearAll() {
    for (const item of this.state.items) {
      if (item.previewUrl) {
        URL.revokeObjectURL(item.previewUrl);
      }
    }

    this.state = {
      items: [],
      selectedId: null,
      busy: false,
    };

    this.elements.previewWrapper.classList.add("hidden");
    this.elements.previewList.innerHTML = "";
    this.elements.previewCount.textContent = "";
    this.elements.receiptList.innerHTML = "";
    this.#toggleResultsSection();
    this.#renderItemsTable(null);
    this.#setItemsDisabled(true);
    this.#renderSelectedExtraction();
    this.#updateAnalyzeButton();
    this.#setStatus("Selecione uma ou mais imagens de recibo para começar.");
  }

  #selectItem(id) {
    if (this.state.selectedId === id) {
      return;
    }

    const exists = this.state.items.some((item) => item.id === id);
    if (!exists) {
      return;
    }

    this.state = { ...this.state, selectedId: id };
    this.#renderPreviewList();
    this.#renderResultsList();
    this.#renderSelectedExtraction();
  }

  #renderPreviewList() {
    const { previewWrapper, previewList, previewCount } = this.elements;
    const { items, selectedId } = this.state;

    if (items.length === 0) {
      previewWrapper.classList.add("hidden");
      previewList.innerHTML = "";
      previewCount.textContent = "";
      return;
    }

    previewWrapper.classList.remove("hidden");
    previewList.innerHTML = "";
    previewCount.textContent = `${items.length} arquivo(s) selecionado(s)`;

    for (const item of items) {
      const li = document.createElement("li");
      li.className = `preview-list__item${item.id === selectedId ? " preview-list__item--selected" : ""}`;
      li.dataset.receiptId = item.id;

      const img = document.createElement("img");
      img.src = item.previewUrl;
      img.alt = item.file?.name ?? "Pré-visualização do recibo";
      img.className = "preview-list__thumb";

      const body = document.createElement("div");
      body.className = "preview-list__body";

      const name = document.createElement("p");
      name.className = "preview-list__name";
      name.textContent = item.file?.name ?? "Recibo sem nome";

      const status = document.createElement("span");
      status.className = "preview-list__status";
      status.textContent = STATUS_LABEL[item.status] ?? item.status;
      if (item.status === "error" && item.errorMessage) {
        status.textContent = `${status.textContent}. ${item.errorMessage}`;
      }

      body.appendChild(name);
      body.appendChild(status);

      const removeBtn = document.createElement("button");
      removeBtn.type = "button";
      removeBtn.className = "preview-list__remove";
      removeBtn.dataset.action = "remove";
      removeBtn.innerHTML = "×";
      removeBtn.setAttribute("aria-label", `Remover ${item.file?.name ?? "recibo"}`);

      li.appendChild(img);
      li.appendChild(body);
      li.appendChild(removeBtn);

      previewList.appendChild(li);
    }
  }

  #renderResultsList() {
    const { receiptList } = this.elements;
    const { items, selectedId } = this.state;

    receiptList.innerHTML = "";

    const analyzable = items.filter((item) => item.extraction || item.status === "processing");
    if (analyzable.length === 0) {
      const empty = document.createElement("li");
      empty.className = "results__list-item";
      empty.textContent = "Nenhum recibo analisado ainda.";
      receiptList.appendChild(empty);
      return;
    }

    for (const item of items) {
      const li = document.createElement("li");
      li.className = "results__list-item";
      if (item.id === selectedId) {
        li.classList.add("results__list-item--active");
      }
      li.dataset.receiptId = item.id;

      const name = document.createElement("span");
      name.textContent = item.file?.name ?? "Recibo sem nome";

      const status = document.createElement("span");
      status.className = "results__list-status";
      status.textContent = STATUS_LABEL[item.status] ?? item.status;

      li.appendChild(name);
      li.appendChild(status);
      receiptList.appendChild(li);
    }
  }

  #renderSelectedExtraction() {
    const selectedItem = this.#getSelectedItem();
    const {
      storeInput,
      totalInput,
      categoryInput,
      tsInput,
      rawDateInput,
      copyResultBtn,
      downloadResultBtn,
    } = this.elements;

    if (!selectedItem) {
      this.#setFormDisabled(true);
      this.#setItemsDisabled(true);
      storeInput.value = "";
      totalInput.value = "";
      categoryInput.value = RECEIPT_CATEGORIES[0]?.id ?? "outros";
      tsInput.value = "";
      rawDateInput.value = "";
      copyResultBtn.disabled = true;
      downloadResultBtn.disabled = true;
      this.#renderItemsTable(null);
      return;
    }

    if (!selectedItem.extraction) {
      this.#setFormDisabled(true);
      this.#setItemsDisabled(true);
      copyResultBtn.disabled = true;
      downloadResultBtn.disabled = true;
      this.#renderItemsTable(null);
      return;
    }

    this.#setFormDisabled(false);
    this.#setItemsDisabled(false);
    storeInput.value = selectedItem.extraction.store;
    totalInput.value = selectedItem.extraction.total ? selectedItem.extraction.total.toFixed(2) : "";
    categoryInput.value = selectedItem.extraction.category;
    tsInput.value = dateToInputValue(selectedItem.extraction.ts);
    rawDateInput.value = selectedItem.extraction.rawDate ?? "";
    copyResultBtn.disabled = false;
    downloadResultBtn.disabled = false;
    this.#renderItemsTable(selectedItem.extraction);
  }

  #setFormDisabled(disabled) {
    const controls = [
      this.elements.storeInput,
      this.elements.totalInput,
      this.elements.categoryInput,
      this.elements.tsInput,
      this.elements.rawDateInput,
    ];
    for (const control of controls) {
      control.disabled = disabled;
    }
  }

  #setItemsDisabled(disabled) {
    const { addItemBtn, itemsTableBody } = this.elements;
    addItemBtn.disabled = disabled;
    itemsTableBody
      .querySelectorAll("input, button")
      .forEach((element) => {
        element.disabled = disabled;
      });
  }

  #renderItemsTable(extraction, focusOptions = null) {
    const { itemsTableBody } = this.elements;
    itemsTableBody.innerHTML = "";

    if (!extraction || extraction.items.length === 0) {
      const row = document.createElement("tr");
      row.className = "items__empty";
      const cell = document.createElement("td");
      cell.colSpan = 5;
      cell.textContent = extraction
        ? "Nenhum item identificado. Adicione manualmente se necessário."
        : "Selecione um recibo analisado para ver os itens.";
      row.appendChild(cell);
      itemsTableBody.appendChild(row);
      return;
    }

    extraction.items.forEach((item, index) => {
      const row = document.createElement("tr");
      row.dataset.index = String(index);

      const descriptionCell = document.createElement("td");
      const descriptionInput = document.createElement("input");
      descriptionInput.type = "text";
      descriptionInput.value = item.description;
      descriptionInput.placeholder = "Descrição do item";
      descriptionInput.dataset.field = "description";
      descriptionInput.dataset.index = String(index);
      descriptionCell.appendChild(descriptionInput);

      const quantityCell = document.createElement("td");
      const quantityInput = document.createElement("input");
      quantityInput.type = "number";
      quantityInput.min = "0";
      quantityInput.step = "0.01";
      quantityInput.value = Number(item.quantity).toString();
      quantityInput.dataset.field = "quantity";
      quantityInput.dataset.index = String(index);
      quantityCell.appendChild(quantityInput);

      const unitCell = document.createElement("td");
      const unitInput = document.createElement("input");
      unitInput.type = "number";
      unitInput.min = "0";
      unitInput.step = "0.01";
      unitInput.value = item.unitPrice.toFixed(2);
      unitInput.dataset.field = "unitPrice";
      unitInput.dataset.index = String(index);
      unitCell.appendChild(unitInput);

      const totalCell = document.createElement("td");
      const totalInput = document.createElement("input");
      totalInput.type = "number";
      totalInput.min = "0";
      totalInput.step = "0.01";
      totalInput.value = item.totalPrice.toFixed(2);
      totalInput.dataset.field = "totalPrice";
      totalInput.dataset.index = String(index);
      totalCell.appendChild(totalInput);

      const actionCell = document.createElement("td");
      const removeBtn = document.createElement("button");
      removeBtn.type = "button";
      removeBtn.className = "items__remove";
      removeBtn.dataset.action = "remove-item";
      removeBtn.dataset.index = String(index);
      removeBtn.textContent = "Remover";
      actionCell.appendChild(removeBtn);

      row.appendChild(descriptionCell);
      row.appendChild(quantityCell);
      row.appendChild(unitCell);
      row.appendChild(totalCell);
      row.appendChild(actionCell);
      itemsTableBody.appendChild(row);
    });

    if (focusOptions) {
      const selector = `[data-field="${focusOptions.field}"][data-index="${focusOptions.index}"]`;
      const focusElement = itemsTableBody.querySelector(selector);
      if (focusElement instanceof HTMLInputElement) {
        focusElement.focus();
        if (
          typeof focusOptions.selectionStart === "number" &&
          typeof focusOptions.selectionEnd === "number"
        ) {
          focusElement.setSelectionRange(focusOptions.selectionStart, focusOptions.selectionEnd);
        } else {
          focusElement.select();
        }
      }
    }
  }

  #addItem() {
    const selectedItem = this.#getSelectedItem();
    if (!selectedItem?.extraction) {
      this.#setStatus("Selecione um recibo analisado antes de adicionar itens.", "error");
      return;
    }

    const items = selectedItem.extraction.items.map((item) => ({ ...item }));
    const nextIndex = items.length + 1;
    items.push({
      description: `Item ${nextIndex}`,
      quantity: 1,
      unitPrice: 0,
      totalPrice: 0,
    });

    const updatedExtraction = selectedItem.extraction.withUpdates({
      items,
      total: this.#calculateItemsTotal(items) || selectedItem.extraction.total,
    });

    this.#updateItem(selectedItem.id, { extraction: updatedExtraction });
    this.#renderItemsTable(updatedExtraction, { index: items.length - 1, field: "description" });
    this.elements.totalInput.value = updatedExtraction.total.toFixed(2);
  }

  #handleItemInput(event) {
    const target = event.target;
    if (!(target instanceof HTMLInputElement)) {
      return;
    }

    const row = target.closest("tr[data-index]");
    const field = target.dataset.field;
    if (!row || !field) {
      return;
    }

    const index = Number.parseInt(row.dataset.index ?? "", 10);
    if (!Number.isInteger(index)) {
      return;
    }

    const selectedItem = this.#getSelectedItem();
    if (!selectedItem?.extraction) {
      return;
    }

    const items = selectedItem.extraction.items.map((item) => ({ ...item }));
    if (!items[index]) {
      return;
    }

    const focusInfo = {
      index,
      field,
      selectionStart: target.selectionStart ?? null,
      selectionEnd: target.selectionEnd ?? null,
    };

    if (field === "description") {
      items[index].description = target.value;
    } else {
      const numeric = toDecimal(target.value);
      if (field === "quantity") {
        items[index].quantity = numeric > 0 ? numeric : 0;
        items[index].totalPrice = Number((items[index].quantity * items[index].unitPrice).toFixed(2));
      } else if (field === "unitPrice") {
        items[index].unitPrice = numeric >= 0 ? numeric : 0;
        items[index].totalPrice = Number((items[index].quantity * items[index].unitPrice).toFixed(2));
      } else if (field === "totalPrice") {
        items[index].totalPrice = numeric >= 0 ? numeric : 0;
      }
    }

    const totalFromItems = this.#calculateItemsTotal(items);
    const updatedExtraction = selectedItem.extraction.withUpdates({
      items,
      total: totalFromItems || selectedItem.extraction.total,
    });

    this.#updateItem(selectedItem.id, { extraction: updatedExtraction });
    this.elements.totalInput.value = updatedExtraction.total
      ? updatedExtraction.total.toFixed(2)
      : "";
    this.#renderItemsTable(updatedExtraction, focusInfo);
  }

  #handleItemClick(event) {
    const target = event.target;
    if (!(target instanceof HTMLElement)) {
      return;
    }

    if (target.dataset.action === "remove-item") {
      event.preventDefault();
      const index = Number.parseInt(target.dataset.index ?? "", 10);
      if (Number.isInteger(index)) {
        this.#removeItemAt(index);
      }
    }
  }

  #removeItemAt(index) {
    const selectedItem = this.#getSelectedItem();
    if (!selectedItem?.extraction) {
      return;
    }

    const items = selectedItem.extraction.items
      .map((item) => ({ ...item }))
      .filter((_, currentIndex) => currentIndex !== index);

    const updatedExtraction = selectedItem.extraction.withUpdates({
      items,
      total: this.#calculateItemsTotal(items),
    });

    this.#updateItem(selectedItem.id, { extraction: updatedExtraction });
    this.#renderItemsTable(updatedExtraction);
    this.elements.totalInput.value = updatedExtraction.total
      ? updatedExtraction.total.toFixed(2)
      : "";
  }

  #calculateItemsTotal(items) {
    const sum = items.reduce(
      (accumulator, item) => accumulator + (Number(item.totalPrice) || 0),
      0,
    );
    return Number(sum.toFixed(2));
  }

  #toggleResultsSection() {
    const { resultsSection } = this.elements;
    const hasExtraction = this.state.items.some((item) => item.extraction);
    resultsSection.classList.toggle("hidden", !hasExtraction);
  }

  #handleResultChange(event) {
    if (event.target.closest(".items__table")) {
      return;
    }

    const selectedItem = this.#getSelectedItem();
    if (!selectedItem?.extraction) {
      return;
    }

    const { name, value } = event.target;
    if (!name) {
      return;
    }

    let updated = selectedItem.extraction;
    switch (name) {
      case "store":
        updated = selectedItem.extraction.withUpdates({ store: value });
        break;
      case "total":
        updated = selectedItem.extraction.withUpdates({ total: toDecimal(value) });
        break;
      case "category":
        updated = selectedItem.extraction.withUpdates({ category: value });
        break;
      case "ts": {
        const parsed = inputValueToDate(value);
        updated = parsed
          ? selectedItem.extraction.withUpdates({ ts: parsed })
          : selectedItem.extraction;
        break;
      }
      case "rawDate":
        updated = selectedItem.extraction.withUpdates({ rawDate: value });
        break;
      default:
        break;
    }

    this.#updateItem(selectedItem.id, { extraction: updated });
  }

  async #copySelected() {
    const selectedItem = this.#getSelectedItem();
    if (!selectedItem?.extraction) {
      this.#setStatus("Selecione um recibo analisado para copiar.", "error");
      return;
    }

    const payload = JSON.stringify(selectedItem.extraction.toJSON(), null, 2);
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(payload);
      } else {
        const textarea = document.createElement("textarea");
        textarea.value = payload;
        textarea.style.position = "fixed";
        textarea.style.opacity = "0";
        document.body.appendChild(textarea);
        textarea.select();
        document.execCommand("copy");
        document.body.removeChild(textarea);
      }
      this.#setStatus("Recibo copiado para a área de transferência.", "success");
    } catch (error) {
      const message = error?.message ?? "Não foi possível copiar o recibo.";
      this.#setStatus(message, "error");
    }
  }

  #downloadSelected() {
    const selectedItem = this.#getSelectedItem();
    if (!selectedItem?.extraction) {
      this.#setStatus("Selecione um recibo analisado para baixar.", "error");
      return;
    }

    const payload = JSON.stringify(selectedItem.extraction.toJSON(), null, 2);
    this.#downloadBlob(
      payload,
      `${(selectedItem.file?.name ?? "recibo").replace(/\.[^/.]+$/, "")}.json`,
    );
    this.#setStatus("Recibo exportado em JSON.", "success");
  }

  #downloadAll() {
    const extracted = this.state.items
      .filter((item) => item.extraction)
      .map((item, index) => ({
        id: item.id,
        fileName: item.file?.name ?? `recibo-${index + 1}.jpg`,
        ...item.extraction.toJSON(),
      }));

    if (extracted.length === 0) {
      this.#setStatus("Nenhum recibo disponível para exportação.", "error");
      return;
    }

    const payload = JSON.stringify(extracted, null, 2);
    this.#downloadBlob(payload, "recibos.json");
    this.#setStatus("Recibos exportados em JSON.", "success");
  }

  #downloadBlob(content, filename) {
    const blob = new Blob([content], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  }

  #getSelectedItem() {
    return this.state.items.find((item) => item.id === this.state.selectedId) ?? null;
  }

  #updateItem(id, patch) {
    this.state = {
      ...this.state,
      items: this.state.items.map((item) =>
        item.id === id
          ? {
              ...item,
              ...patch,
            }
          : item,
      ),
    };
  }

  #setBusy(value) {
    this.state = { ...this.state, busy: value };
    this.#updateAnalyzeButton();
  }

  #updateAnalyzeButton() {
    const { analyzeBtn } = this.elements;
    analyzeBtn.disabled = this.state.busy || this.state.items.length === 0;
  }

  #setStatus(message, variant = "neutral") {
    const { statusMessage } = this.elements;
    if (!statusMessage) return;

    statusMessage.textContent = message;
    statusMessage.classList.remove("status--error", "status--success");

    if (variant === "error") {
      statusMessage.classList.add("status--error");
    } else if (variant === "success") {
      statusMessage.classList.add("status--success");
    }
  }
}
