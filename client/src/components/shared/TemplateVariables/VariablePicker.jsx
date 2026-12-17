"use client";

import { Button, Chip, Popover, PopoverContent, PopoverTrigger, Tooltip } from "@heroui/react";
import { Braces, Check } from "lucide-react";

export function VariablePicker({ title, tooltip, variableGroups, templateText = "", isDisabled = false, onSelect, onDeselect }) {
  return (
    <Tooltip
      showArrow
      placement="right"
      size="sm"
      content={tooltip}
      classNames={{ base: "before:rounded-none before:shadow-none shadow-none", content: "rounded-md border-none shadow-none" }}
    >
      <div>
        <Popover placement="bottom-end">
          <PopoverTrigger>
            <Button
              isIconOnly
              size="sm"
              variant="light"
              className="text-gray-400 hover:text-primary-500"
              aria-label={title}
              isDisabled={isDisabled}
            >
              <Braces className="w-4 h-4" />
            </Button>
          </PopoverTrigger>
          <PopoverContent className="p-3 w-60">
            {variableGroups.map(({ group, groupLabel, variables }) => (
              <div key={group} className="mb-3 w-full last:mb-0">
                <p className="mb-2 text-xs font-semibold text-gray-500 uppercase tracking-wide">
                  {groupLabel}
                </p>
                <div className="flex flex-wrap gap-1">
                  {variables.map(({ key, variableLabel }) => {
                    const isSelected = templateText.includes(key);
                    return (
                      <Chip
                        key={key}
                        size="sm"
                        variant="flat"
                        color="primary"
                        role="button"
                        aria-pressed={isSelected}
                        startContent={isSelected ? <Check className="w-3 h-3" /> : null}
                        className={isSelected
                          ? "cursor-pointer bg-green-800 text-xs text-white border border-green-800"
                          : "cursor-pointer bg-green-200 text-xs text-green-800 border border-green-300"}
                        onClick={() => (isSelected ? onDeselect(key) : onSelect(key))}
                      >
                        {variableLabel}
                      </Chip>
                    );
                  })}
                </div>
              </div>
            ))}
          </PopoverContent>
        </Popover>
      </div>
    </Tooltip>
  );
}
