"use client";

import {
  Autocomplete,
  AutocompleteItem,
} from "@heroui/react";
import { useTranslations } from "next-intl";

import { useHeroUILabels } from "@/hooks/useHeroUILabels";

import { useCategorySelector } from "./hooks/useCategorySelector";
import { SelectedCategoryChips } from "./SelectedCategoryChips";

export function CategorySelector({
  categories = [],
  categoriesLoading = false,
  selectedCategories = [],
  onSelectionChange,
  createCategory,
  isRequired = false,
}) {
  const productsTranslations = useTranslations("products");
  const { autocompleteListboxProps, autocompleteClearButtonProps } = useHeroUILabels();
  const {
    comboboxInputRef,
    searchValue,
    setSearchValue,
    clearSearchValue,
    categoryOptions,
    selectedCategoryIdSet,
    selectedCategoryChips,
    removeSelectedCategory,
    typedCategoryName,
    hasMatchingCategory,
    createOptionKey,
    isSelectorLoading,
    handleAutocompleteSelection,
  } = useCategorySelector({
    categories,
    categoriesLoading,
    selectedCategories,
    onSelectionChange,
    createCategory,
  });
  const createOptionLabel = createOptionKey
    ? productsTranslations("modal.createCategoryOption", { name: typedCategoryName })
    : null;
  const showEmptyCategoriesMessage = categoryOptions.length === 0 && !createOptionKey;

  return (
    <div className="space-y-3">
      <Autocomplete
        ref={comboboxInputRef}
        label={productsTranslations("modal.productCategoryLabel")}
        placeholder={productsTranslations("modal.categorySelectPlaceholder")}
        inputValue={searchValue}
        selectedKey={null}
        isLoading={isSelectorLoading}
        isRequired={isRequired}
        errorMessage={productsTranslations("modal.errorMsgSelectEmpty")}
        allowsCustomValue
        allowsEmptyCollection
        isClearable
        clearButtonProps={autocompleteClearButtonProps}
        listboxProps={autocompleteListboxProps}
        menuTrigger="focus"
        onInputChange={setSearchValue}
        onSelectionChange={handleAutocompleteSelection}
        onClear={clearSearchValue}
      >
        {categoryOptions.map((category) => (
          <AutocompleteItem
            key={category.id}
            textValue={category.name}
            data-category-id={category.id}
          >
            <div className="flex items-center justify-between gap-3">
              <span>{category.name}</span>
              {selectedCategoryIdSet.has(category.key) ? (
                <span aria-hidden="true" className="text-green-700 text-sm font-semibold">
                  ✓
                </span>
              ) : null}
            </div>
          </AutocompleteItem>
        ))}

        {showEmptyCategoriesMessage ? (
          <AutocompleteItem key="empty-categories" isDisabled textValue={productsTranslations("modal.noCategoriesAvailable")}>
            {productsTranslations("modal.noCategoriesAvailable")}
          </AutocompleteItem>
        ) : null}

        {!hasMatchingCategory && createOptionKey ? (
          <AutocompleteItem
            key={createOptionKey}
            textValue={createOptionLabel}
            data-create-value={typedCategoryName}
          >
            {createOptionLabel}
          </AutocompleteItem>
        ) : null}
      </Autocomplete>

      <SelectedCategoryChips categories={selectedCategoryChips} onRemove={removeSelectedCategory} />
    </div>
  );
}
