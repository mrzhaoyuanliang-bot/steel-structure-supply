import { jsPDF } from "jspdf";

let fontReadyPromise: Promise<void> | null = null;

function arrayBufferToBase64(buffer: ArrayBuffer) {
  const bytes = new Uint8Array(buffer);
  const chunkSize = 0x8000;
  let binary = "";

  for (let i = 0; i < bytes.length; i += chunkSize) {
    const chunk = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...chunk);
  }

  return btoa(binary);
}

export async function applyChineseFont(doc: jsPDF) {
  try {
    const fontFileName = "arial-unicode.ttf";
    const fontName = "ArialUnicodeMS";

    if (!fontReadyPromise) {
      fontReadyPromise = (async () => {
        const fontUrl = `${window.location.origin}/fonts/${fontFileName}`;
        const response = await fetch(fontUrl);
        if (!response.ok) {
          throw new Error(`字体加载失败: ${response.status}`);
        }
        const fontData = await response.arrayBuffer();
        const base64Font = arrayBufferToBase64(fontData);
        doc.addFileToVFS(fontFileName, base64Font);
        doc.addFont(fontFileName, fontName, "normal");
      })();
    }

    await fontReadyPromise;

    if (!doc.getFontList()[fontName]) {
      const fontUrl = `${window.location.origin}/fonts/${fontFileName}`;
      const response = await fetch(fontUrl);
      if (!response.ok) {
        throw new Error(`字体加载失败: ${response.status}`);
      }
      const fontData = await response.arrayBuffer();
      const base64Font = arrayBufferToBase64(fontData);
      doc.addFileToVFS(fontFileName, base64Font);
      doc.addFont(fontFileName, fontName, "normal");
    }

    doc.setFont(fontName);

    console.log("✅ 中文字体加载成功");
  } catch (err) {
    console.error("❌ 加载中文字体失败:", err);
  }
}
