"use client";

import { useEffect, useMemo, useRef, useState } from "react";

import {
  Button,
  DateRangePicker,
  Modal,
  ModalBody,
  ModalContent,
  ModalFooter,
  ModalHeader,
  Select,
  SelectItem,
  Textarea,
} from "@heroui/react";
import { parseDate } from "@internationalized/date";
import { useTranslations } from "next-intl";

import { useBitcoinPrice } from "@/components/hooks/useBitcoinPrice";
import { useHeroUILabels } from "@/hooks/useHeroUILabels";
import { buildRequiredFieldErrorMessage } from "@/lib/requiredFieldErrorMessage";
import { useConfigurations } from "@/providers/configurations/configurationsProvider";

import { MAX_LIGHTNING_INVOICE_DESCRIPTION_LENGTH } from "../LightningInvoiceDescription";

import {
  formatInvoiceAmount,
  formatInvoiceDuration,
  formatPayoutAccountName,
  getCurrencyAcronymForClient,
  getInvoiceClientPaymentMethod,
} from "./invoiceFormatters";
import {
  calculateLightningInvoiceExpiresAt,
  formatLightningInvoiceExpiresAt,
  formatLightningInvoiceExpiryDays,
  getConfiguredLightningInvoiceExpiryDays,
  isLongLightningInvoiceExpiry,
  LIGHTNING_INVOICE_EXPIRY_DAYS_OPTIONS,
} from "./lightningInvoiceExpiry";

const GENERATE_INVOICE_FORM_ID = "generate-invoice-form";

const EMPTY_INVOICE_FORM = {
  clientId: "",
  periodStart: "",
  periodEnd: "",
  payoutAccountId: "",
};

const PERIOD_CALENDAR_CLASS_NAMES = {
  cellButton: "data-[today=true]:ring-2 data-[today=true]:ring-primary data-[today=true]:font-semibold",
};

function toPeriodRangeValue(periodStart, periodEnd) {
  if (!periodStart || !periodEnd) return null;
  try {
    return { start: parseDate(periodStart), end: parseDate(periodEnd) };
  } catch {
    return null;
  }
}

export function GenerateInvoiceModal({
  clients,
  currencies,
  isOpen,
  onClose,
  onPreview,
  onSubmit,
  payoutAccounts,
}) {
  const invoiceTranslations = useTranslations("freelanceInvoices");
  const { config: businessConfig } = useConfigurations();
  const configuredLightningInvoiceExpiryDays = getConfiguredLightningInvoiceExpiryDays(businessConfig);
  const { selectListboxProps } = useHeroUILabels();
  const [invoiceForm, setInvoiceForm] = useState(EMPTY_INVOICE_FORM);
  const [lightningInvoiceExpiryDays, setLightningInvoiceExpiryDays] = useState(configuredLightningInvoiceExpiryDays);
  const [invoicePreview, setInvoicePreview] = useState(null);
  const [lightningInvoiceDescription, setLightningInvoiceDescription] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isPreviewing, setIsPreviewing] = useState(false);
  const isSubmittingRef = useRef(false);
  const isPreviewingRef = useRef(false);

  const selectedClient = useMemo(
    () => clients.find((client) => client.id === invoiceForm.clientId) || null,
    [clients, invoiceForm.clientId],
  );
  const selectedClientPaymentMethod = getInvoiceClientPaymentMethod(selectedClient);
  const selectedCurrencyAcronym = getCurrencyAcronymForClient(selectedClient, currencies);
  const bankPayoutAccounts = useMemo(
    () => payoutAccounts.filter((payoutAccount) => payoutAccount.type === "bank"),
    [payoutAccounts],
  );
  const { currentRate, isLoading: bitcoinRateLoading } = useBitcoinPrice({
    currencyAcronym: selectedClientPaymentMethod === "lightning" ? selectedCurrencyAcronym : null,
  });

  useEffect(() => {
    if (!isOpen) {
      setInvoiceForm(EMPTY_INVOICE_FORM);
      setInvoicePreview(null);
      setLightningInvoiceExpiryDays(configuredLightningInvoiceExpiryDays);
      return;
    }

    setInvoiceForm((previousInvoiceForm) => ({
      ...previousInvoiceForm,
      clientId: previousInvoiceForm.clientId || clients[0]?.id || "",
      payoutAccountId: previousInvoiceForm.payoutAccountId || bankPayoutAccounts[0]?.id || "",
    }));
  }, [bankPayoutAccounts, clients, configuredLightningInvoiceExpiryDays, isOpen]);

  const needsBankPayoutAccount = selectedClientPaymentMethod === "bank";
  const needsBitcoinRate = selectedClientPaymentMethod === "lightning";
  const lightningInvoiceExpiresAt = calculateLightningInvoiceExpiresAt(lightningInvoiceExpiryDays);
  const expiryDayUnits = {
    singleDayUnit: invoiceTranslations("generate.lightningInvoiceExpirySingleDayUnit"),
    multipleDaysUnit: invoiceTranslations("generate.lightningInvoiceExpiryMultipleDaysUnit"),
  };
  const canSubmit = Boolean(
    invoiceForm.clientId &&
    invoiceForm.periodStart &&
    invoiceForm.periodEnd &&
    (!needsBankPayoutAccount || invoiceForm.payoutAccountId) &&
    (!needsBitcoinRate || currentRate),
  );

  const buildInvoiceRequest = () => {
    const invoiceRequest = {
      clientId: invoiceForm.clientId,
      periodStart: invoiceForm.periodStart,
      periodEnd: invoiceForm.periodEnd,
    };

    if (needsBankPayoutAccount) {
      invoiceRequest.payoutAccountId = invoiceForm.payoutAccountId;
    }

    if (needsBitcoinRate) {
      invoiceRequest.exchangeRate = currentRate;
      invoiceRequest.exchangeRateCurrency = selectedCurrencyAcronym.toLowerCase();
      invoiceRequest.lightningInvoiceExpiryDays = lightningInvoiceExpiryDays;
    }

    return invoiceRequest;
  };

  const buildGenerateInvoiceRequest = () => {
    const editedLightningInvoiceDescription = lightningInvoiceDescription.trim();
    const hasEditedLightningInvoiceDescription =
      editedLightningInvoiceDescription && editedLightningInvoiceDescription !== invoicePreview.lightningInvoiceDescription;

    return {
      ...buildInvoiceRequest(),
      ...(hasEditedLightningInvoiceDescription && { lightningInvoiceDescription: editedLightningInvoiceDescription }),
    };
  };

  const updateInvoiceForm = (invoiceFormUpdates) => {
    setInvoicePreview(null);
    setInvoiceForm((previousInvoiceForm) => ({
      ...previousInvoiceForm,
      ...invoiceFormUpdates,
    }));
  };

  const handlePreview = async () => {
    if (isPreviewingRef.current || !canSubmit) return;

    isPreviewingRef.current = true;
    try {
      setIsPreviewing(true);
      const previewedInvoice = await onPreview(buildInvoiceRequest());
      setInvoicePreview(previewedInvoice);
      setLightningInvoiceDescription(previewedInvoice?.lightningInvoiceDescription ?? "");
    } catch {
      return;
    } finally {
      isPreviewingRef.current = false;
      setIsPreviewing(false);
    }
  };

  const handleSubmit = async (submitEvent) => {
    submitEvent.preventDefault();
    if (isSubmittingRef.current || !canSubmit) return;

    if (!invoicePreview) {
      await handlePreview();
      return;
    }

    isSubmittingRef.current = true;
    try {
      setIsSubmitting(true);
      await onSubmit(buildGenerateInvoiceRequest());
      onClose();
    } catch {
      return;
    } finally {
      isSubmittingRef.current = false;
      setIsSubmitting(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onOpenChange={(nextOpenState) => {
        if (!nextOpenState) onClose();
      }}
      placement="center"
      backdrop="blur"
      shouldBlockScroll={false}
      classNames={{
        backdrop: "backdrop-blur-xs bg-white/10",
        wrapper: "items-start h-auto",
        base: "my-auto max-h-[90dvh] overflow-hidden",
        body: "min-h-0 overflow-y-auto",
      }}
    >
      <ModalContent>
        <ModalHeader>{invoiceTranslations("generate.title")}</ModalHeader>
        <ModalBody>
          <form id={GENERATE_INVOICE_FORM_ID} className="flex min-h-0 flex-1 flex-col gap-4" onSubmit={handleSubmit}>
            <Select
              listboxProps={selectListboxProps}
              label={invoiceTranslations("generate.clientLabel")}
              selectedKeys={invoiceForm.clientId ? [invoiceForm.clientId] : []}
              isRequired
              errorMessage={buildRequiredFieldErrorMessage(invoiceTranslations("generate.clientRequired"))}
              onSelectionChange={(selectedClientKeys) => {
                const selectedClientId = Array.from(selectedClientKeys)[0] || "";
                setInvoiceForm((previousInvoiceForm) => ({
                  ...previousInvoiceForm,
                  clientId: selectedClientId,
                }));
                setInvoicePreview(null);
              }}
            >
              {clients.map((client) => (
                <SelectItem key={client.id}>{client.name}</SelectItem>
              ))}
            </Select>

            <DateRangePicker
              label={invoiceTranslations("generate.periodLabel")}
              aria-label={invoiceTranslations("generate.periodLabel")}
              value={toPeriodRangeValue(invoiceForm.periodStart, invoiceForm.periodEnd)}
              calendarProps={{ classNames: PERIOD_CALENDAR_CLASS_NAMES }}
              isRequired
              errorMessage={(periodValidation) => (
                periodValidation.validationDetails?.valueMissing
                  ? invoiceTranslations("generate.periodRequired")
                  : periodValidation.validationErrors.join(" ")
              )}
              onChange={(selectedPeriodRange) => {
                updateInvoiceForm({
                  periodStart: selectedPeriodRange?.start?.toString() ?? "",
                  periodEnd: selectedPeriodRange?.end?.toString() ?? "",
                });
              }}
            />

            {needsBitcoinRate && (
              <Select
                label={invoiceTranslations("generate.lightningInvoiceExpiryLabel")}
                selectedKeys={[String(lightningInvoiceExpiryDays)]}
                disallowEmptySelection
                description={
                  isLongLightningInvoiceExpiry(lightningInvoiceExpiryDays)
                    ? invoiceTranslations("generate.lightningInvoiceLongExpiryWarning")
                    : `${invoiceTranslations("generate.lightningInvoiceExpiresOn")} ${formatLightningInvoiceExpiresAt(lightningInvoiceExpiresAt)}`
                }
                classNames={{
                  description: isLongLightningInvoiceExpiry(lightningInvoiceExpiryDays) ? "text-warning-600" : "",
                }}
                onSelectionChange={(selectedExpiryDaysKeys) => {
                  const selectedExpiryDays = Array.from(selectedExpiryDaysKeys)[0];
                  if (selectedExpiryDays) setLightningInvoiceExpiryDays(Number(selectedExpiryDays));
                }}
              >
                {LIGHTNING_INVOICE_EXPIRY_DAYS_OPTIONS.map((expiryDaysOption) => (
                  <SelectItem key={String(expiryDaysOption)}>
                    {formatLightningInvoiceExpiryDays(expiryDaysOption, expiryDayUnits)}
                  </SelectItem>
                ))}
              </Select>
            )}

            {invoicePreview?.lightningInvoiceDescription && (
              <Textarea
                label={invoiceTranslations("generate.lightningInvoiceDescriptionLabel")}
                description={`${invoiceTranslations("generate.lightningInvoiceDescriptionHelp")} ${lightningInvoiceDescription.length}/${MAX_LIGHTNING_INVOICE_DESCRIPTION_LENGTH}`}
                placeholder={invoicePreview.lightningInvoiceDescription}
                value={lightningInvoiceDescription}
                maxLength={MAX_LIGHTNING_INVOICE_DESCRIPTION_LENGTH}
                minRows={1}
                maxRows={3}
                isDisabled={isSubmitting}
                onChange={(descriptionChangeEvent) => setLightningInvoiceDescription(descriptionChangeEvent.target.value.replace(/\s*\n\s*/g, " "))}
                onKeyDown={(descriptionKeyEvent) => {
                  if (descriptionKeyEvent.key === "Enter") descriptionKeyEvent.preventDefault();
                }}
              />
            )}

            {needsBankPayoutAccount && (
              <Select
                listboxProps={selectListboxProps}
                label={invoiceTranslations("generate.payoutAccountLabel")}
                selectedKeys={invoiceForm.payoutAccountId ? [invoiceForm.payoutAccountId] : []}
                isRequired
                errorMessage={invoiceTranslations("generate.payoutAccountError")}
                isInvalid={bankPayoutAccounts.length === 0}
                onSelectionChange={(selectedPayoutAccountKeys) => {
                  const selectedPayoutAccountId = Array.from(selectedPayoutAccountKeys)[0] || "";
                  updateInvoiceForm({
                    payoutAccountId: selectedPayoutAccountId,
                  });
                }}
              >
                {bankPayoutAccounts.map((payoutAccount) => (
                  <SelectItem key={payoutAccount.id}>
                    {formatPayoutAccountName(payoutAccount) || invoiceTranslations("generate.unnamedPayoutAccount")}
                  </SelectItem>
                ))}
              </Select>
            )}

            <div className="rounded-lg border border-green-200 bg-green-50 p-3 space-y-2">
              <p className="text-sm font-semibold text-green-900">{invoiceTranslations("generate.summaryTitle")}</p>
              <p className="text-sm text-green-900">
                {invoiceTranslations("generate.paymentMethodSummary", {
                  paymentMethod: selectedClientPaymentMethod
                    ? invoiceTranslations(`paymentMethods.${selectedClientPaymentMethod}`)
                    : "-",
                })}
              </p>
              {needsBitcoinRate && (
                <p className="text-sm text-green-900">
                  {bitcoinRateLoading
                    ? invoiceTranslations("generate.loadingBitcoinRate")
                    : invoiceTranslations("generate.bitcoinRateSummary", {
                      currency: selectedCurrencyAcronym,
                      rate: currentRate ?? "-",
                    })}
                </p>
              )}
              {needsBitcoinRate && (
                <p className="text-sm text-green-900">
                  {`${invoiceTranslations("generate.lightningInvoiceExpirySummary")} ${formatLightningInvoiceExpiresAt(lightningInvoiceExpiresAt)} (${formatLightningInvoiceExpiryDays(lightningInvoiceExpiryDays, expiryDayUnits)})`}
                </p>
              )}
              <p className="text-xs text-green-800">{invoiceTranslations("generate.confirmationNote")}</p>
            </div>

            {invoicePreview && (
              <div className="flex min-h-36 flex-col rounded-lg border border-gray-200 overflow-hidden">
                <div className="bg-gray-50 px-3 py-2">
                  <p className="text-sm font-semibold text-gray-800">
                    {invoiceTranslations("generate.previewTitle")}
                  </p>
                  <p className="text-xs text-gray-500">
                    {invoiceTranslations("generate.previewSubtitle")}
                  </p>
                </div>
                <div
                  role="list"
                  aria-label={invoiceTranslations("generate.previewTitle")}
                  className="min-h-0 overflow-y-auto divide-y divide-gray-100"
                >
                  {invoicePreview.lineItems.map((previewLineItem) => (
                    <div role="listitem" key={`${previewLineItem.projectId}-${previewLineItem.taskId}`} className="grid grid-cols-[1fr_72px_88px] gap-2 px-3 py-2 text-sm">
                      <div className="min-w-0">
                        <p className="truncate font-medium">{previewLineItem.projectName}</p>
                        <p className="truncate text-xs text-gray-500">{previewLineItem.taskName}</p>
                      </div>
                      <span>{formatInvoiceDuration(previewLineItem.quantityMinutes)}</span>
                      <span className="text-right font-medium">
                        {formatInvoiceAmount(previewLineItem.amountCents, invoicePreview.currencyAcronym)}
                      </span>
                    </div>
                  ))}
                </div>
                <div className="flex justify-between bg-gray-50 px-3 py-2 text-sm font-semibold">
                  <span>{invoiceTranslations("total")}</span>
                  <span>{formatInvoiceAmount(invoicePreview.totalCents, invoicePreview.currencyAcronym)}</span>
                </div>
              </div>
            )}
          </form>
        </ModalBody>
        <ModalFooter className="flex justify-between">
          <Button
            variant="bordered"
            type="button"
            className="px-6 py-2 border border-border text-foreground hover:bg-muted disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
            onPress={onClose}
            isDisabled={isSubmitting}
          >
            {invoiceTranslations("generate.cancelButton")}
          </Button>
          <Button
            color="primary"
            className="bg-green-800"
            type="submit"
            form={GENERATE_INVOICE_FORM_ID}
            isDisabled={isSubmitting || isPreviewing || !canSubmit}
            isLoading={isSubmitting || isPreviewing}
          >
            {invoicePreview
              ? invoiceTranslations("generate.submitButton")
              : invoiceTranslations("generate.previewButton")}
          </Button>
        </ModalFooter>
      </ModalContent>
    </Modal>
  );
}
