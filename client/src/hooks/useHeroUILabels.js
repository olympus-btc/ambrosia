import { useMemo } from "react";

import { useTranslations } from "next-intl";

const PAGINATION_CONTROL_TRANSLATION_KEYS = {
  prev: "previousPage",
  next: "nextPage",
  dots: "morePages",
};

export function useHeroUILabels() {
  const heroUILabelTranslations = useTranslations("heroUILabels");

  return useMemo(() => {
    const getPaginationItemAriaLabel = (paginationItem) => {
      const paginationControlTranslationKey = PAGINATION_CONTROL_TRANSLATION_KEYS[paginationItem];
      return paginationControlTranslationKey
        ? heroUILabelTranslations(paginationControlTranslationKey)
        : `${heroUILabelTranslations("page")} ${paginationItem}`;
    };

    return {
      autocompleteListboxProps: { emptyContent: heroUILabelTranslations("noMatchingOptions") },
      selectListboxProps: { emptyContent: heroUILabelTranslations("noAvailableOptions") },
      autocompleteClearButtonProps: { "aria-label": heroUILabelTranslations("clearValue") },
      getPaginationItemAriaLabel,
    };
  }, [heroUILabelTranslations]);
}
