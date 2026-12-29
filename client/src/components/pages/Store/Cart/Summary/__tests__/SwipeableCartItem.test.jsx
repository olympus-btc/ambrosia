import { act, fireEvent, render, screen } from "@testing-library/react";

import { SwipeableCartItem } from "../SwipeableCartItem";

describe("SwipeableCartItem", () => {
  describe("non-touch device", () => {
    it("renders children directly without a wrapper", () => {
      render(
        <SwipeableCartItem onRemove={jest.fn()} isTouchDevice={false}>
          <div data-testid="child-content" />
        </SwipeableCartItem>,
      );

      expect(screen.getByTestId("child-content")).toBeInTheDocument();
      expect(screen.queryByTestId("trash-icon")).not.toBeInTheDocument();
    });
  });

  describe("touch device", () => {
    it("renders children inside the swipeable wrapper", () => {
      render(
        <SwipeableCartItem onRemove={jest.fn()} isTouchDevice>
          <div data-testid="child-content" />
        </SwipeableCartItem>,
      );

      expect(screen.getByTestId("child-content")).toBeInTheDocument();
    });

    it("renders the delete label in the swipe background", () => {
      render(
        <SwipeableCartItem onRemove={jest.fn()} isTouchDevice>
          <div />
        </SwipeableCartItem>,
      );

      expect(screen.getByText("summary.swipeDelete")).toBeInTheDocument();
    });

    it("calls onRemove when drag exceeds the delete threshold", () => {
      jest.useFakeTimers();
      const onRemove = jest.fn();
      const { container } = render(
        <SwipeableCartItem onRemove={onRemove} isTouchDevice>
          <div />
        </SwipeableCartItem>,
      );

      const dragElement = container.querySelector(".relative").lastElementChild;

      fireEvent.touchStart(dragElement, { touches: [{ clientX: 200 }] });
      fireEvent.touchMove(dragElement, { touches: [{ clientX: 50 }] });
      fireEvent.touchEnd(dragElement);

      act(() => jest.advanceTimersByTime(200));
      expect(onRemove).toHaveBeenCalled();
      jest.useRealTimers();
    });

    it("does not call onRemove when drag is within the threshold", () => {
      jest.useFakeTimers();
      const onRemove = jest.fn();
      const { container } = render(
        <SwipeableCartItem onRemove={onRemove} isTouchDevice>
          <div />
        </SwipeableCartItem>,
      );

      const dragElement = container.querySelector(".relative").lastElementChild;

      fireEvent.touchStart(dragElement, { touches: [{ clientX: 200 }] });
      fireEvent.touchMove(dragElement, { touches: [{ clientX: 150 }] });
      fireEvent.touchEnd(dragElement);

      act(() => jest.advanceTimersByTime(200));
      expect(onRemove).not.toHaveBeenCalled();
      jest.useRealTimers();
    });
  });
});
