import { render, screen } from "@testing-library/react";

import { I18nProvider } from "../I18nProvider";
import { LocalizedHeroUIProvider, resolveHeroUILocale } from "../LocalizedHeroUIProvider";

jest.mock("next-intl", () => ({
  ...jest.requireActual("../../../__tests__/__mocks__/next/next-intl.js"),
  NextIntlClientProvider: ({ children: translatedContent }) => translatedContent,
}));

jest.mock("@heroui/react", () => ({
  HeroUIProvider: ({ children: providedContent, locale: heroUILocale, disableAnimation }) => (
    <div data-testid="heroui-provider" data-locale={heroUILocale} data-disable-animation={String(disableAnimation)}>
      {providedContent}
    </div>
  ),
}));

function renderLocalizedHeroUIProvider() {
  render(
    <I18nProvider>
      <LocalizedHeroUIProvider disableAnimation>
        <span>Alice</span>
      </LocalizedHeroUIProvider>
    </I18nProvider>,
  );
}

beforeEach(() => {
  localStorage.clear();
});

describe("resolveHeroUILocale", () => {
  it("maps each app language to the locale HeroUI formats dates with", () => {
    expect(resolveHeroUILocale("es")).toBe("es-MX");
    expect(resolveHeroUILocale("en")).toBe("en-US");
  });

  it("falls back to English for an unknown app language", () => {
    expect(resolveHeroUILocale("fr")).toBe("en-US");
  });
});

describe("LocalizedHeroUIProvider", () => {
  it("gives HeroUI the Spanish locale when the app is in Spanish", async () => {
    localStorage.setItem("locale", "es");

    renderLocalizedHeroUIProvider();

    expect(await screen.findByTestId("heroui-provider")).toHaveAttribute("data-locale", "es-MX");
  });

  it("gives HeroUI the English locale by default", () => {
    renderLocalizedHeroUIProvider();

    expect(screen.getByTestId("heroui-provider")).toHaveAttribute("data-locale", "en-US");
  });

  it("keeps passing the other HeroUI provider options and renders its content", () => {
    renderLocalizedHeroUIProvider();

    expect(screen.getByTestId("heroui-provider")).toHaveAttribute("data-disable-animation", "true");
    expect(screen.getByText("Alice")).toBeInTheDocument();
  });
});
