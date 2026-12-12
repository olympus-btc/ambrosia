import { useRouter } from "next/navigation";

import { act, render, screen, fireEvent } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

const mockAddToast = jest.fn();
jest.mock("@heroui/react", () => ({
  ...jest.requireActual("@heroui/react"),
  addToast: (...toastArguments) => mockAddToast(...toastArguments),
}));

jest.mock("@/hooks/turn/useTurn", () => ({
  useTurn: jest.fn(),
}));

jest.mock("next/navigation", () => ({
  useRouter: jest.fn(),
}));

import { useTurn } from "@/hooks/turn/useTurn";

import OpenTurnForm from "../OpenTurnForm";

const mockOpenShift = jest.fn();
const mockUpdateTurn = jest.fn();
const mockRefreshTurn = jest.fn();
const mockBack = jest.fn();

function setupMocks() {
  useTurn.mockReturnValue({ openShift: mockOpenShift, updateTurn: mockUpdateTurn, refreshTurn: mockRefreshTurn });
  useRouter.mockReturnValue({ back: mockBack });
}

beforeEach(() => {
  jest.clearAllMocks();
  setupMocks();
});

describe("OpenTurnForm", () => {
  describe("rendering", () => {
    it("renders the initial amount input", () => {
      render(<OpenTurnForm />);
      expect(screen.getByText("initialAmount")).toBeInTheDocument();
    });

    it("renders the submit button", () => {
      render(<OpenTurnForm />);
      expect(screen.getByText("openShiftButton")).toBeInTheDocument();
    });

    it("renders the cancel button", () => {
      render(<OpenTurnForm />);
      expect(screen.getByText("cancel")).toBeInTheDocument();
    });
  });

  describe("form submission", () => {
    it("calls openShift with the current initialAmount on submit", async () => {
      mockOpenShift.mockResolvedValue(7);
      const { container } = render(<OpenTurnForm />);

      fireEvent.submit(container.querySelector("form"));

      await screen.findByText("openShiftButton");
      expect(mockOpenShift).toHaveBeenCalledWith(0);
    });

    it("calls updateTurn with the returned shift id", async () => {
      mockOpenShift.mockResolvedValue(42);
      const { container } = render(<OpenTurnForm />);

      fireEvent.submit(container.querySelector("form"));

      await screen.findByText("openShiftButton");
      expect(mockUpdateTurn).toHaveBeenCalledWith(42);
    });

    it("calls onOpened callback with the returned shift id", async () => {
      const onOpened = jest.fn();
      mockOpenShift.mockResolvedValue(9);
      const { container } = render(<OpenTurnForm onOpened={onOpened} />);

      fireEvent.submit(container.querySelector("form"));

      await screen.findByText("openShiftButton");
      expect(onOpened).toHaveBeenCalledWith(9);
    });

    it("does not call onOpened when not provided", async () => {
      mockOpenShift.mockResolvedValue(1);
      const { container } = render(<OpenTurnForm />);

      fireEvent.submit(container.querySelector("form"));
      await screen.findByText("openShiftButton");
    });

    it("shows a success toast after opening the shift", async () => {
      mockOpenShift.mockResolvedValue(1);
      const { container } = render(<OpenTurnForm />);

      fireEvent.submit(container.querySelector("form"));

      await screen.findByText("openShiftButton");
      expect(mockAddToast).toHaveBeenCalledWith(
        expect.objectContaining({ color: "success", description: "openShiftSuccess" }),
      );
    });

    it("does not submit twice while the shift is opening", async () => {
      let resolveOpenShift;
      mockOpenShift.mockReturnValue(new Promise((resolveShift) => { resolveOpenShift = resolveShift; }));
      const { container } = render(<OpenTurnForm />);
      const form = container.querySelector("form");

      fireEvent.submit(form);
      fireEvent.submit(form);

      expect(mockOpenShift).toHaveBeenCalledTimes(1);

      resolveOpenShift(1);
      await screen.findByText("openShiftButton");
    });
  });

  describe("error handling", () => {
    it("shows error message when openShift throws", async () => {
      mockOpenShift.mockRejectedValue(new Error("Server error"));
      const { container } = render(<OpenTurnForm />);

      fireEvent.submit(container.querySelector("form"));

      expect(await screen.findByText("openShiftError")).toBeInTheDocument();
    });

    it("shows an error toast when openShift throws", async () => {
      mockOpenShift.mockRejectedValue(new Error("Server error"));
      const { container } = render(<OpenTurnForm />);

      fireEvent.submit(container.querySelector("form"));

      await screen.findByText("openShiftError");
      expect(mockAddToast).toHaveBeenCalledWith(
        expect.objectContaining({ color: "danger", description: "Server error" }),
      );
    });

    it("clears error on subsequent submit attempt", async () => {
      mockOpenShift.mockRejectedValueOnce(new Error("fail")).mockResolvedValue(1);
      const { container } = render(<OpenTurnForm />);
      const form = container.querySelector("form");

      fireEvent.submit(form);
      await screen.findByText("openShiftError");

      fireEvent.submit(form);
      await screen.findByText("openShiftButton");
    });
  });

  describe("validation", () => {
    it("accepts $0 as a valid opening amount", async () => {
      mockOpenShift.mockResolvedValue(1);
      const { container } = render(<OpenTurnForm />);

      fireEvent.submit(container.querySelector("form"));
      await screen.findByText("openShiftButton");

      expect(mockOpenShift).toHaveBeenCalledWith(0);
      expect(screen.queryByText("invalidAmount")).not.toBeInTheDocument();
    });
  });

  describe("shift_already_open handling", () => {
    it("calls refreshTurn when server returns shift_already_open", async () => {
      mockOpenShift.mockRejectedValue(new Error("shift_already_open"));
      mockRefreshTurn.mockResolvedValue(null);
      const { container } = render(<OpenTurnForm />);

      fireEvent.submit(container.querySelector("form"));
      await screen.findByText("openShiftButton");

      expect(mockRefreshTurn).toHaveBeenCalledTimes(1);
    });

    it("does not show error message when shift_already_open", async () => {
      mockOpenShift.mockRejectedValue(new Error("shift_already_open"));
      mockRefreshTurn.mockResolvedValue(null);
      const { container } = render(<OpenTurnForm />);

      fireEvent.submit(container.querySelector("form"));
      await screen.findByText("openShiftButton");

      expect(screen.queryByText("openShiftError")).not.toBeInTheDocument();
    });
  });

  describe("cancel", () => {
    it("calls router.back() when cancel button is pressed", async () => {
      const user = userEvent.setup();
      render(<OpenTurnForm />);
      await user.click(screen.getByText("cancel"));
      expect(mockBack).toHaveBeenCalled();
    });
  });

  describe("loading state", () => {
    it("shows openingShift text while submitting", async () => {
      let resolveShift;
      mockOpenShift.mockReturnValue(new Promise((res) => { resolveShift = res; }));
      const { container } = render(<OpenTurnForm />);

      fireEvent.submit(container.querySelector("form"));

      expect(await screen.findByText("openingShift")).toBeInTheDocument();

      resolveShift(1);
      await screen.findByText("openShiftButton");
    });
  });

  describe("validation", () => {
    it("shows the translated required message when the opening cash is empty", async () => {
      const user = userEvent.setup();
      render(<OpenTurnForm />);
      const openingCashInput = screen.getByLabelText("initialAmount");

      await user.clear(openingCashInput);
      act(() => {
        openingCashInput.checkValidity();
      });

      expect(screen.getByText("initialAmountRequired")).toBeInTheDocument();
    });
  });
});
