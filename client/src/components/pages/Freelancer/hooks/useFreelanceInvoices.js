"use client";

import { useCallback, useEffect, useState } from "react";

import { toArray } from "@/components/utils/array";
import { httpClient, parseJsonResponse } from "@/lib/http";

import { buildParsedHttpError } from "../../Store/utils/buildHttpError";

export function useFreelanceInvoices({ skipForbiddenRedirect = false } = {}) {
  const [invoices, setInvoices] = useState([]);
  const [selectedInvoice, setSelectedInvoice] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadingInvoiceDetail, setLoadingInvoiceDetail] = useState(false);
  const [loadError, setLoadError] = useState(null);
  const [forbidden, setForbidden] = useState(false);

  const loadInvoices = useCallback(async () => {
    const invoicesResponse = await httpClient("/freelance/invoices", { skipForbiddenRedirect });
    setForbidden(invoicesResponse.status === 403);
    if (!invoicesResponse.ok) return;

    const invoicesData = await parseJsonResponse(invoicesResponse, []);
    setInvoices(toArray(invoicesData));
  }, [skipForbiddenRedirect]);

  const fetchInvoices = useCallback(async () => {
    setLoading(true);
    setLoadError(null);

    try {
      await loadInvoices();
    } catch (loadInvoicesError) {
      setLoadError(loadInvoicesError);
    } finally {
      setLoading(false);
    }
  }, [loadInvoices]);

  const loadInvoiceDetail = useCallback(async (invoiceId) => {
    const invoiceDetailResponse = await httpClient(`/freelance/invoices/${invoiceId}`, {
      skipForbiddenRedirect: true,
    });

    if (invoiceDetailResponse.ok === false) {
      throw await buildParsedHttpError(invoiceDetailResponse, "Error loading freelance invoice");
    }

    return await parseJsonResponse(invoiceDetailResponse, null);
  }, []);

  const fetchInvoiceDetail = useCallback(
    async (invoiceId) => {
      setLoadingInvoiceDetail(true);

      try {
        const invoiceDetailData = await loadInvoiceDetail(invoiceId);
        setSelectedInvoice(invoiceDetailData);
        return invoiceDetailData;
      } finally {
        setLoadingInvoiceDetail(false);
      }
    },
    [loadInvoiceDetail],
  );

  const refreshInvoice = useCallback(
    async (invoiceId) => {
      const [refreshedInvoice] = await Promise.all([loadInvoiceDetail(invoiceId), loadInvoices()]);
      setSelectedInvoice((currentInvoice) => (
        currentInvoice?.id === invoiceId ? refreshedInvoice : currentInvoice
      ));
    },
    [loadInvoiceDetail, loadInvoices],
  );

  const createFreelanceInvoice = useCallback(
    async (invoiceRequest) => {
      const createInvoiceResponse = await httpClient("/freelance/invoices", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(invoiceRequest),
        skipForbiddenRedirect: true,
      });

      if (createInvoiceResponse.ok === false) {
        throw await buildParsedHttpError(createInvoiceResponse, "Error creating freelance invoice");
      }

      const createdInvoiceData = await parseJsonResponse(createInvoiceResponse, {});
      await fetchInvoices();
      return createdInvoiceData;
    },
    [fetchInvoices],
  );

  const previewFreelanceInvoice = useCallback(async (invoiceRequest) => {
    const previewInvoiceResponse = await httpClient("/freelance/invoices/preview", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify(invoiceRequest),
      skipForbiddenRedirect: true,
    });

    if (previewInvoiceResponse.ok === false) {
      throw await buildParsedHttpError(previewInvoiceResponse, "Error previewing freelance invoice");
    }

    return await parseJsonResponse(previewInvoiceResponse, {});
  }, []);

  const fetchInvoicePaymentMethods = useCallback(async () => {
    const paymentMethodsResponse = await httpClient("/freelance/invoices/payment-methods", {
      skipForbiddenRedirect: true,
    });

    if (paymentMethodsResponse.ok === false) {
      throw await buildParsedHttpError(paymentMethodsResponse, "Error loading invoice payment methods");
    }

    return toArray(await parseJsonResponse(paymentMethodsResponse, []));
  }, []);

  const registerManualPayment = useCallback(
    async (invoiceId, manualPaymentRequest) => {
      const manualPaymentResponse = await httpClient(`/freelance/invoices/${invoiceId}/manual-payment`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(manualPaymentRequest),
        skipForbiddenRedirect: true,
      });

      if (manualPaymentResponse.ok === false) {
        throw await buildParsedHttpError(manualPaymentResponse, "Error registering manual invoice payment");
      }

      const paidInvoiceData = await parseJsonResponse(manualPaymentResponse, null);
      setSelectedInvoice(paidInvoiceData);
      await fetchInvoices();
      return paidInvoiceData;
    },
    [fetchInvoices],
  );

  const undoManualPayment = useCallback(
    async (invoiceId) => {
      const undoPaymentResponse = await httpClient(`/freelance/invoices/${invoiceId}/manual-payment`, {
        method: "DELETE",
        skipForbiddenRedirect: true,
      });

      if (undoPaymentResponse.ok === false) {
        throw await buildParsedHttpError(undoPaymentResponse, "Error undoing manual invoice payment");
      }

      const unpaidInvoiceData = await parseJsonResponse(undoPaymentResponse, null);
      setSelectedInvoice(unpaidInvoiceData);
      await fetchInvoices();
      return unpaidInvoiceData;
    },
    [fetchInvoices],
  );

  useEffect(() => {
    fetchInvoices();
  }, [fetchInvoices]);

  return {
    invoices,
    selectedInvoice,
    loading,
    loadingInvoiceDetail,
    error: loadError,
    forbidden,
    refetch: fetchInvoices,
    fetchInvoiceDetail,
    refreshInvoice,
    createFreelanceInvoice,
    previewFreelanceInvoice,
    fetchInvoicePaymentMethods,
    registerManualPayment,
    undoManualPayment,
    clearSelectedInvoice: () => setSelectedInvoice(null),
  };
}
