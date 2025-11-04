export function arrayBufferToBase64(buffer) {
  const bytes = new Uint8Array(buffer);
  const chunkSize = 0x8000;
  let binary = '';

  for (let i = 0; i < bytes.length; i += chunkSize) {
    const chunk = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...chunk);
  }

  if (typeof btoa === "function") {
    return btoa(binary);
  }

  return Buffer.from(bytes).toString("base64");
}

export async function fileToInlineData(file) {
  if (!file) {
    throw new Error('Nenhum arquivo fornecido para análise.');
  }

  const buffer = await file.arrayBuffer();
  const data = arrayBufferToBase64(buffer);
  const mimeType = file.type || 'image/jpeg';

  return {
    inlineData: {
      data,
      mimeType,
    },
  };
}
