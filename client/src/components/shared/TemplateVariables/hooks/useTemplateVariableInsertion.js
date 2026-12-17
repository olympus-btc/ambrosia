import { useRef } from "react";

import { insertVariable } from "../insertVariable";
import { removeVariable } from "../removeVariable";

export function useTemplateVariableInsertion(templateText, onTemplateTextChange) {
  const cursorRangeRef = useRef(null);

  const rememberCursorRange = (event) => {
    cursorRangeRef.current = { start: event.target.selectionStart, end: event.target.selectionEnd };
  };

  const selectVariable = (variable) => {
    const { updatedTemplateText, cursorPosition } = insertVariable(templateText, variable, cursorRangeRef.current);
    cursorRangeRef.current = { start: cursorPosition, end: cursorPosition };
    onTemplateTextChange(updatedTemplateText);
  };

  const deselectVariable = (variable) => {
    cursorRangeRef.current = null;
    onTemplateTextChange(removeVariable(templateText, variable));
  };

  return { rememberCursorRange, selectVariable, deselectVariable };
}
