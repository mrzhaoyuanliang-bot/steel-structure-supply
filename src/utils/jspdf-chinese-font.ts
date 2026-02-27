import { jsPDF } from "jspdf";

export async function applyChineseFont(doc: jsPDF) {
  try {
    const fontUrl = `${window.location.origin}/fonts/msyh.ttf`;
    const response = await fetch(fontUrl);
    const fontData = await response.arrayBuffer();

    // ✅ 将字体注册进 jsPDF 虚拟文件系统
    const fontName = "NotoSansSC";
    const base64Font = btoa(String.fromCharCode(...new Uint8Array(fontData)));
    doc.addFileToVFS("msyh.ttf", base64Font);
    doc.addFont("msyh.ttf", fontName, "normal");
    doc.setFont(fontName);

    console.log("✅ 中文字体加载成功");
  } catch (err) {
    console.error("❌ 加载中文字体失败:", err);
  }
}
