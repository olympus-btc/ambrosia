import { buildRequiredFieldErrorMessage } from "../requiredFieldErrorMessage";

const REQUIRED_CLIENT_MESSAGE = "Select a client.";

function buildFieldValidation({ valueMissing = false, validationErrors = [] } = {}) {
  return {
    isInvalid: valueMissing || validationErrors.length > 0,
    validationDetails: { valueMissing },
    validationErrors,
  };
}

describe("buildRequiredFieldErrorMessage", () => {
  it("returns the required field message when the value is missing", () => {
    const getClientErrorMessage = buildRequiredFieldErrorMessage(REQUIRED_CLIENT_MESSAGE);

    expect(getClientErrorMessage(buildFieldValidation({ valueMissing: true, validationErrors: ["Please fill out this field."] })))
      .toBe(REQUIRED_CLIENT_MESSAGE);
  });

  it("joins the other validation errors when the value is present", () => {
    const getClientErrorMessage = buildRequiredFieldErrorMessage(REQUIRED_CLIENT_MESSAGE);

    expect(getClientErrorMessage(buildFieldValidation({ validationErrors: ["Value must be 1 or more.", "Value is too long."] })))
      .toBe("Value must be 1 or more. Value is too long.");
  });

  it("returns an empty message when the field has no errors", () => {
    const getClientErrorMessage = buildRequiredFieldErrorMessage(REQUIRED_CLIENT_MESSAGE);

    expect(getClientErrorMessage(buildFieldValidation())).toBe("");
  });
});
