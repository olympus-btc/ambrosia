import { renderHook } from "@testing-library/react";

import { useHeroUILabels } from "@/hooks/useHeroUILabels";

const mockTranslatorsByNamespace = {};

jest.mock("next-intl", () => ({
  useTranslations: (namespace) => {
    mockTranslatorsByNamespace[namespace] ??= (key) => `${namespace}.${key}`;
    return mockTranslatorsByNamespace[namespace];
  },
}));

function renderHeroUILabels() {
  const { result: heroUILabelsHook } = renderHook(() => useHeroUILabels());
  return heroUILabelsHook.current;
}

describe("useHeroUILabels", () => {
  it("translates the message an Autocomplete shows when nothing matches the typed text", () => {
    expect(renderHeroUILabels().autocompleteListboxProps).toEqual({
      emptyContent: "heroUILabels.noMatchingOptions",
    });
  });

  it("translates the message a Select shows when it has no options", () => {
    expect(renderHeroUILabels().selectListboxProps).toEqual({
      emptyContent: "heroUILabels.noAvailableOptions",
    });
  });

  it("labels the Autocomplete clear button", () => {
    expect(renderHeroUILabels().autocompleteClearButtonProps).toEqual({
      "aria-label": "heroUILabels.clearValue",
    });
  });

  it("labels the previous, next and ellipsis pagination buttons", () => {
    const { getPaginationItemAriaLabel } = renderHeroUILabels();

    expect(getPaginationItemAriaLabel("prev")).toBe("heroUILabels.previousPage");
    expect(getPaginationItemAriaLabel("next")).toBe("heroUILabels.nextPage");
    expect(getPaginationItemAriaLabel("dots")).toBe("heroUILabels.morePages");
  });

  it("labels each page button with the translated word for page and its number", () => {
    const { getPaginationItemAriaLabel } = renderHeroUILabels();

    expect(getPaginationItemAriaLabel(1)).toBe("heroUILabels.page 1");
    expect(getPaginationItemAriaLabel(12)).toBe("heroUILabels.page 12");
  });

  it("keeps the same labels between renders while the language does not change", () => {
    const { result: heroUILabelsHook, rerender } = renderHook(() => useHeroUILabels());
    const firstRenderLabels = heroUILabelsHook.current;

    rerender();

    expect(heroUILabelsHook.current).toBe(firstRenderLabels);
  });
});
