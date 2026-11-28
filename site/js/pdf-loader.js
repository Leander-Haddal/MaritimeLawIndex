const resourceTables = new Map();

function decodeBase64(value) {
  if (typeof value !== "string" || value.length % 4 ||
      !/^(?:[A-Za-z0-9+/]+={0,2})?$/.test(value)) throw new Error("Invalid base64 PDF data.");
  const raw = atob(value);
  const bytes = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
  return bytes;
}

async function resourceTable(kind) {
  const filename = { cMapUrl: "cmaps.json", standardFontDataUrl: "fonts.json" }[kind];
  if (!filename) throw new Error("Unsupported PDF text resource.");
  if (!resourceTables.has(kind)) {
    const request = fetch(new URL("../vendor/" + filename, import.meta.url))
      .then(response => {
        if (!response.ok) throw new Error("PDF text resource is unavailable.");
        return response.json();
      })
      .catch(error => { resourceTables.delete(kind); throw error; });
    resourceTables.set(kind, request);
  }
  return resourceTables.get(kind);
}

class LocalPdfResources {
  async fetch({ kind, filename }) {
    const table = await resourceTable(kind);
    if (!Object.hasOwn(table, filename)) throw new Error("Missing bundled PDF text resource.");
    return decodeBase64(table[filename]);
  }
}

export async function loadPdfSource(source) {
  const pdfjs = await import("../vendor/pdfjs.mjs");
  pdfjs.GlobalWorkerOptions.workerSrc = new URL("../vendor/pdf.worker.mjs", import.meta.url).href;
  return pdfjs.getDocument({
    ...source, BinaryDataFactory: LocalPdfResources, useWorkerFetch: false,
    disableFontFace: true, useSystemFonts: false, useWasm: false, useWasmSimd: false,
    disableWorkerRendering: true, enableXfa: false, isEvalSupported: false,
    verbosity: 0,
  });
}
