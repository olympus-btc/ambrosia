import { act, renderHook } from "@testing-library/react";

import { useTemplateVariableInsertion } from "../useTemplateVariableInsertion";

function renderVariableInsertion(templateText) {
  const onTemplateTextChange = jest.fn();
  const { result, rerender } = renderHook(
    ({ currentTemplateText }) => useTemplateVariableInsertion(currentTemplateText, onTemplateTextChange),
    { initialProps: { currentTemplateText: templateText } },
  );
  return { result, rerender, onTemplateTextChange };
}

function placeCursor(result, selectionStart, selectionEnd = selectionStart) {
  act(() => result.current.rememberCursorRange({ target: { selectionStart, selectionEnd } }));
}

describe("useTemplateVariableInsertion", () => {
  it("inserts the variable at the end when the cursor was never placed", () => {
    const { result, onTemplateTextChange } = renderVariableInsertion("Work for");

    act(() => result.current.selectVariable("{{client.name}}"));

    expect(onTemplateTextChange).toHaveBeenCalledWith("Work for {{client.name}}");
  });

  it("inserts the variable where the cursor was left", () => {
    const { result, onTemplateTextChange } = renderVariableInsertion("Hi bob!");

    placeCursor(result, 3, 6);
    act(() => result.current.selectVariable("{{client.name}}"));

    expect(onTemplateTextChange).toHaveBeenCalledWith("Hi {{client.name}}!");
  });

  it("inserts consecutive variables one after the other", () => {
    const { result, rerender, onTemplateTextChange } = renderVariableInsertion("!");

    placeCursor(result, 0);
    act(() => result.current.selectVariable("{{client.name}}"));
    rerender({ currentTemplateText: "{{client.name}}!" });
    act(() => result.current.selectVariable("{{invoice.total}}"));

    expect(onTemplateTextChange).toHaveBeenLastCalledWith("{{client.name}} {{invoice.total}}!");
  });

  it("removes the variable and forgets the cursor position", () => {
    const { result, rerender, onTemplateTextChange } = renderVariableInsertion("{{client.name}} pays");

    placeCursor(result, 0);
    act(() => result.current.deselectVariable("{{client.name}}"));
    expect(onTemplateTextChange).toHaveBeenLastCalledWith("pays");

    rerender({ currentTemplateText: "pays" });
    act(() => result.current.selectVariable("{{invoice.total}}"));
    expect(onTemplateTextChange).toHaveBeenLastCalledWith("pays {{invoice.total}}");
  });
});
