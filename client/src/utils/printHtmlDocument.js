function loadDocumentFonts(printWindow, documentFonts) {
  return Promise.all(documentFonts.map(({ fontFamily, fontFile }) => {
    const documentFont = new printWindow.FontFace(fontFamily, fontFile);
    printWindow.document.fonts.add(documentFont);
    return documentFont.load();
  }));
}

export function printHtmlDocument({ htmlContent, title = "Document", documentFonts = [] }) {
  const printDocumentBlob = new Blob([htmlContent], { type: "text/html;charset=utf-8" });
  const printDocumentUrl = URL.createObjectURL(printDocumentBlob);
  const printWindow = window.open(printDocumentUrl, "_blank");
  if (!printWindow) {
    URL.revokeObjectURL(printDocumentUrl);
    throw new Error("Print window was blocked");
  }

  printWindow.addEventListener("load", () => {
    loadDocumentFonts(printWindow, documentFonts).then(() => printWindow.document.fonts.ready).then(() => {
      printWindow.document.title = title;
      printWindow.focus();
      printWindow.print();
      URL.revokeObjectURL(printDocumentUrl);
    });
  }, { once: true });
}
