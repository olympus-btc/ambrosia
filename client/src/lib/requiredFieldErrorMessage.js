export function buildRequiredFieldErrorMessage(requiredFieldMessage) {
  return (fieldValidation) => (
    fieldValidation.validationDetails?.valueMissing
      ? requiredFieldMessage
      : fieldValidation.validationErrors.join(" ")
  );
}
