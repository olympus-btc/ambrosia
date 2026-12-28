import { printHtmlDocument } from "../printHtmlDocument";

describe("printHtmlDocument", () => {
  let originalWindowOpen;
  let originalCreateObjectURL;
  let originalRevokeObjectURL;

  beforeEach(() => {
    originalWindowOpen = window.open;
    originalCreateObjectURL = URL.createObjectURL;
    originalRevokeObjectURL = URL.revokeObjectURL;
    URL.createObjectURL = jest.fn(() => "blob:invoice-document");
    URL.revokeObjectURL = jest.fn();
  });

  afterEach(() => {
    window.open = originalWindowOpen;
    URL.createObjectURL = originalCreateObjectURL;
    URL.revokeObjectURL = originalRevokeObjectURL;
  });

  it("opens the html document blob and prints after it loads and its fonts are ready", async () => {
    let loadHandler;
    let markFontsReady;
    const printWindow = {
      document: {
        title: "",
        fonts: {
          ready: new Promise((resolve) => {
            markFontsReady = resolve;
          }),
        },
      },
      focus: jest.fn(),
      print: jest.fn(),
      addEventListener: jest.fn((eventName, handler) => {
        if (eventName === "load") loadHandler = handler;
      }),
    };
    window.open = jest.fn(() => printWindow);

    printHtmlDocument({
      htmlContent: "<html><body>Invoice</body></html>",
      title: "Invoice 2026-0001",
    });

    expect(URL.createObjectURL).toHaveBeenCalledWith(expect.any(Blob));
    expect(window.open).toHaveBeenCalledWith("blob:invoice-document", "_blank");
    expect(printWindow.addEventListener).toHaveBeenCalledWith("load", expect.any(Function), { once: true });

    loadHandler();
    await Promise.resolve();

    expect(printWindow.print).not.toHaveBeenCalled();

    markFontsReady();
    await new Promise((resolve) => {
      setTimeout(resolve, 0);
    });

    expect(printWindow.document.title).toBe("Invoice 2026-0001");
    expect(printWindow.focus).toHaveBeenCalledTimes(1);
    expect(printWindow.print).toHaveBeenCalledTimes(1);
    expect(URL.revokeObjectURL).toHaveBeenCalledWith("blob:invoice-document");
  });

  it("adds the document fonts to the print window before printing", async () => {
    let loadHandler;
    const printSteps = [];
    const fontFile = Uint8Array.from([1, 2, 3]);
    const printWindow = {
      FontFace: jest.fn(function FontFace(fontFamily, fontSource) {
        this.fontFamily = fontFamily;
        this.fontSource = fontSource;
        this.load = () => Promise.resolve().then(() => printSteps.push("font loaded"));
      }),
      document: {
        title: "",
        fonts: { add: jest.fn(() => printSteps.push("font added")), ready: Promise.resolve() },
      },
      focus: jest.fn(),
      print: jest.fn(() => printSteps.push("printed")),
      addEventListener: jest.fn((eventName, handler) => {
        loadHandler = handler;
      }),
    };
    window.open = jest.fn(() => printWindow);

    printHtmlDocument({ htmlContent: "<p>Invoice</p>", documentFonts: [{ fontFamily: "SelectionLayer", fontFile }] });
    loadHandler();
    await new Promise((resolve) => {
      setTimeout(resolve, 0);
    });

    expect(printWindow.FontFace).toHaveBeenCalledWith("SelectionLayer", fontFile);
    expect(printSteps).toEqual(["font added", "font loaded", "printed"]);
  });

  it("throws when the print window is blocked", () => {
    window.open = jest.fn(() => null);

    expect(() => {
      printHtmlDocument({
        htmlContent: "<html><body>Invoice</body></html>",
      });
    }).toThrow("Print window was blocked");
    expect(URL.revokeObjectURL).toHaveBeenCalledWith("blob:invoice-document");
  });
});
