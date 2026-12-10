import { formatLightningInvoiceExpiryDays } from "../lightningInvoiceExpiry";

const expiryDayUnits = { singleDayUnit: "day", multipleDaysUnit: "days" };

describe("formatLightningInvoiceExpiryDays", () => {
  it("uses the single day unit for one day", () => {
    expect(formatLightningInvoiceExpiryDays(1, expiryDayUnits)).toBe("1 day");
  });

  it("uses the multiple days unit for more than one day", () => {
    expect(formatLightningInvoiceExpiryDays(14, expiryDayUnits)).toBe("14 days");
  });
});
