import { render, screen, fireEvent, waitFor } from "@testing-library/react";

import { I18nProvider } from "@/i18n/I18nProvider";

import { EditUsersModal } from "../EditUsersModal";

jest.mock("framer-motion", () => {
  const React = require("react");
  const Mock = React.forwardRef(({ children, ...props }, ref) => (
    <div ref={ref} {...props}>{children}</div>
  ));

  Mock.displayName = "MotionDiv";

  return {
    __esModule: true,
    AnimatePresence: ({ children }) => children,
    LazyMotion: ({ children }) => children,
    domAnimation: {},
    motion: new Proxy({}, { get: () => Mock }),
    m: new Proxy({}, { get: () => Mock }),
  };
});

jest.mock("@heroui/react", () => {
  const actual = jest.requireActual("@heroui/react");
  return { ...actual, addToast: jest.fn() };
});

const roles = [
  { id: "seller", role: "Seller" },
  { id: "admin", role: "Admin" },
];

const baseData = {
  userId: 7,
  userName: "Jane Doe",
  userPin: "654321",
  userPhone: "0987654321",
  userEmail: "jane@test.com",
  userRole: "admin",
  currentUserPin: "1234",
};

const localStorageMock = {
  getItem: jest.fn(),
  setItem: jest.fn(),
  clear: jest.fn(),
};
global.localStorage = localStorageMock;

const { addToast } = require("@heroui/react");

const renderModal = (props = {}) => render(
  <I18nProvider>
    <EditUsersModal
      data={baseData}
      setData={jest.fn()}
      roles={roles}
      onChange={jest.fn()}
      updateUser={jest.fn()}
      editUsersShowModal
      setEditUsersShowModal={jest.fn()}
      {...props}
    />
  </I18nProvider>,
);

beforeEach(() => {
  jest.spyOn(console, "error").mockImplementation(() => {});
  jest.spyOn(console, "warn").mockImplementation(() => {});
});

afterEach(() => {
  jest.restoreAllMocks();
});

describe("EditUsersModal", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("renders user data and translations", () => {
    renderModal();

    expect(screen.getByText("users.modal.titleEdit")).toBeInTheDocument();
    expect(screen.getByDisplayValue("Jane Doe")).toBeInTheDocument();
    expect(screen.getByDisplayValue("0987654321")).toBeInTheDocument();
    expect(screen.getByLabelText("users.modal.userPinLabel")).toBeInTheDocument();
    expect(screen.getByLabelText("users.modal.userPinConfirmLabel")).toBeInTheDocument();
    expect(screen.getByLabelText("users.modal.authorizationPinLabel")).toBeInTheDocument();
  });

  it("closes and resets data on cancel", () => {
    const setData = jest.fn();
    const setEditUsersShowModal = jest.fn();

    renderModal({ setData, setEditUsersShowModal });

    fireEvent.click(screen.getByText("users.modal.cancelButton"));

    expect(setData).toHaveBeenCalledWith({
      userId: "",
      userName: "",
      userPin: "",
      userPhone: "",
      userEmail: "",
      userRole: roles[0].id,
      currentUserPin: "",
    });
    expect(setEditUsersShowModal).toHaveBeenCalledWith(false);
  });

  it("saves changes and closes on submit", async () => {
    const setData = jest.fn();
    const setEditUsersShowModal = jest.fn();
    const updateUser = jest.fn(() => Promise.resolve());

    renderModal({ setData, setEditUsersShowModal, updateUser });

    fireEvent.change(screen.getByLabelText("users.modal.userPinConfirmLabel"), {
      target: { value: baseData.userPin },
    });
    fireEvent.click(screen.getByText("users.modal.editButton"));

    await waitFor(() => expect(updateUser).toHaveBeenCalledWith(baseData));
    expect(addToast).toHaveBeenCalledWith({
      description: "users.toasts.updateSuccess",
      color: "success",
    });
    expect(setData).toHaveBeenCalledWith({
      userId: "",
      userName: "",
      userPin: "",
      userPhone: "",
      userEmail: "",
      userRole: "Vendedor",
      currentUserPin: "",
    });
    expect(setEditUsersShowModal).toHaveBeenCalledWith(false);
  });

  it("does not reset or close when updateUser fails", async () => {
    const setData = jest.fn();
    const setEditUsersShowModal = jest.fn();
    const updateUser = jest.fn(() => Promise.reject(new Error("update failed")));

    renderModal({ setData, setEditUsersShowModal, updateUser });

    fireEvent.change(screen.getByLabelText("users.modal.userPinConfirmLabel"), {
      target: { value: baseData.userPin },
    });
    fireEvent.click(screen.getByText("users.modal.editButton"));

    await waitFor(() => expect(updateUser).toHaveBeenCalledWith(baseData));
    expect(addToast).not.toHaveBeenCalledWith({
      description: "users.toasts.updateSuccess",
      color: "success",
    });
    expect(setData).not.toHaveBeenCalled();
    expect(setEditUsersShowModal).not.toHaveBeenCalledWith(false);
  });

  it("does not submit twice while update is pending", async () => {
    const setData = jest.fn();
    const setEditUsersShowModal = jest.fn();
    let resolveUpdateUser;
    const updateUser = jest.fn(() => new Promise((resolve) => {
      resolveUpdateUser = resolve;
    }));

    renderModal({ setData, setEditUsersShowModal, updateUser });

    fireEvent.change(screen.getByLabelText("users.modal.userPinConfirmLabel"), {
      target: { value: baseData.userPin },
    });
    const submitButton = screen.getByText("users.modal.editButton");
    fireEvent.click(submitButton);
    fireEvent.click(submitButton);

    await waitFor(() => expect(updateUser).toHaveBeenCalledTimes(1));

    resolveUpdateUser();

    await waitFor(() => {
      expect(setEditUsersShowModal).toHaveBeenCalledWith(false);
    });
  });

  it("normalizes phone and pin to digits and toggles pin visibility", () => {
    const onChange = jest.fn();

    renderModal({ onChange });

    fireEvent.change(screen.getByLabelText("users.modal.userPhoneLabel"), { target: { value: "55-6a" } });
    expect(onChange).toHaveBeenLastCalledWith({ ...baseData, userPhone: "556" });

    fireEvent.change(screen.getByLabelText("users.modal.userPinLabel"), { target: { value: "9x8y" } });
    expect(onChange).toHaveBeenLastCalledWith({ ...baseData, userPin: "98" });

    const pinInput = screen.getByLabelText("users.modal.userPinLabel");
    expect(pinInput).toHaveAttribute("type", "password");

    fireEvent.click(screen.getByRole("button", { name: "Show PIN" }));
    expect(pinInput).toHaveAttribute("type", "text");
  });

  it("updates name, email, and role values", () => {
    const onChange = jest.fn();
    renderModal({ onChange });

    fireEvent.change(screen.getByLabelText("users.modal.userNameLabel"), { target: { value: "Updated Name" } });
    expect(onChange).toHaveBeenLastCalledWith({ ...baseData, userName: "Updated Name" });

    fireEvent.change(screen.getByLabelText("users.modal.userEmailLabel"), { target: { value: "updated@test.com" } });
    expect(onChange).toHaveBeenLastCalledWith({ ...baseData, userEmail: "updated@test.com" });

    const roleSelect = screen.getAllByLabelText("users.modal.userRoleLabel")[0];
    fireEvent.change(roleSelect, { target: { value: "seller" } });
    expect(onChange).toHaveBeenLastCalledWith({ ...baseData, userRole: "seller" });
  });

  it("renders empty values when data fields are null", () => {
    renderModal({
      data: {
        userId: 1,
        userName: null,
        userPin: null,
        userPhone: null,
        userEmail: null,
        userRole: "",
      },
      roles: [],
    });

    expect(screen.getByLabelText("users.modal.userNameLabel")).toHaveValue("");
    expect(screen.getByLabelText("users.modal.userEmailLabel")).toHaveValue("");
    expect(screen.getByLabelText("users.modal.userPhoneLabel")).toHaveValue("");
    expect(screen.getByLabelText("users.modal.userPinLabel")).toHaveValue("");
    const roleSelect = screen.getAllByLabelText("users.modal.userRoleLabel")[0];
    expect(roleSelect).toHaveValue("");
  });

  it("name is required but pin is optional and enforces min length when provided", () => {
    renderModal();

    const pinInput = screen.getByLabelText("users.modal.userPinLabel");
    expect(pinInput).toHaveAttribute("minlength", "6");
    expect(pinInput).not.toHaveAttribute("required");
    expect(screen.getByLabelText("users.modal.userNameLabel")).toHaveAttribute("required");
  });

  it("submit button is disabled when role is empty", () => {
    renderModal({ data: { ...baseData, userRole: "" } });

    expect(screen.getByText("users.modal.editButton").closest("button")).toBeDisabled();
  });

  it("submit button is enabled when role is selected", () => {
    renderModal();
    fireEvent.change(screen.getByLabelText("users.modal.userPinConfirmLabel"), {
      target: { value: baseData.userPin },
    });

    expect(screen.getByText("users.modal.editButton").closest("button")).not.toBeDisabled();
  });

  it("blocks a PIN update when the confirmation does not match", () => {
    const updateUser = jest.fn();
    renderModal({ updateUser });

    const confirmationInput = screen.getByLabelText("users.modal.userPinConfirmLabel");
    fireEvent.change(confirmationInput, { target: { value: "123456" } });

    expect(screen.getByText("users.modal.userPinMismatchError")).toBeInTheDocument();
    expect(screen.getByText("users.modal.editButton").closest("button")).toBeDisabled();

    fireEvent.submit(confirmationInput.closest("form"));

    expect(updateUser).not.toHaveBeenCalled();
  });

  it("allows saving other changes when the PIN is left blank", async () => {
    const updateUser = jest.fn(() => Promise.resolve());
    renderModal({ data: { ...baseData, userPin: "" }, updateUser });

    expect(screen.queryByLabelText("users.modal.userPinConfirmLabel")).not.toBeInTheDocument();
    fireEvent.click(screen.getByText("users.modal.editButton"));

    await waitFor(() => expect(updateUser).toHaveBeenCalledWith({ ...baseData, userPin: "" }));
  });

  it("clears PIN confirmation when the edit modal is closed", () => {
    const setData = jest.fn();
    const setEditUsersShowModal = jest.fn();
    renderModal({ setData, setEditUsersShowModal });

    const confirmationInput = screen.getByLabelText("users.modal.userPinConfirmLabel");
    fireEvent.change(confirmationInput, { target: { value: baseData.userPin } });
    fireEvent.click(screen.getByText("users.modal.cancelButton"));

    expect(confirmationInput).toHaveValue("");
    expect(setEditUsersShowModal).toHaveBeenCalledWith(false);
  });

  it("resets role to empty when no roles are available", () => {
    const setData = jest.fn();
    const setEditUsersShowModal = jest.fn();

    renderModal({ roles: [], setData, setEditUsersShowModal });

    fireEvent.click(screen.getByText("users.modal.cancelButton"));

    expect(setData).toHaveBeenCalledWith({
      userId: "",
      userName: "",
      userPin: "",
      userPhone: "",
      userEmail: "",
      userRole: "",
      currentUserPin: "",
    });
    expect(setEditUsersShowModal).toHaveBeenCalledWith(false);
  });
});
