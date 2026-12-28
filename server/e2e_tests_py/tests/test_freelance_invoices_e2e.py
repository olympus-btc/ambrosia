"""End-to-end tests for creating freelance invoices for bank clients."""

import json
import logging
import uuid

import pytest

from ambrosia.api_utils import assert_status_code

logger = logging.getLogger(__name__)

PERIOD_START = "2026-01-01"
PERIOD_END = "2026-01-31"
ENTRY_DATE = "2026-01-15"


class TestFreelanceBankInvoices:
    """A bank client invoice stores its encrypted payout snapshot."""

    @pytest.fixture
    async def currency_id(self, admin_client):
        list_currencies_response = await admin_client.get("/payments/currencies")
        assert_status_code(list_currencies_response, 200, "Failed to fetch currencies")
        return list_currencies_response.json()[0]["id"]

    @pytest.fixture
    async def bank_payout_account_id(self, admin_client, currency_id):
        create_payout_account_response = await admin_client.post(
            "/freelance/payout-accounts",
            json={
                "type": "bank",
                "accountHolder": "Jane Doe",
                "bankName": "E2E Bank",
                "accountNumber": "123456789",
                "currencyId": currency_id,
            },
        )
        assert_status_code(
            create_payout_account_response,
            201,
            "Failed to create bank payout account",
        )
        return create_payout_account_response.json()["id"]

    @pytest.fixture
    async def bank_client_with_billable_hours(
        self, admin_client, currency_id, bank_payout_account_id
    ):
        unique_suffix = str(uuid.uuid4())[:8]
        create_client_response = await admin_client.post(
            "/freelance/clients",
            json={
                "name": f"e2e_bank_client_{unique_suffix}",
                "currencyId": currency_id,
                "hourlyRateCents": 5000,
                "billingCycle": "monthly",
                "paymentMethods": ["bank"],
            },
        )
        assert_status_code(create_client_response, 201, "Failed to create bank client")
        client_id = create_client_response.json()["id"]

        create_project_response = await admin_client.post(
            f"/freelance/clients/{client_id}/projects",
            json={"name": f"e2e_project_{unique_suffix}", "status": "in_progress"},
        )
        assert_status_code(create_project_response, 201, "Failed to create project")
        project_id = create_project_response.json()["id"]

        create_task_response = await admin_client.post(
            "/freelance/tasks", json={"name": f"e2e_task_{unique_suffix}"}
        )
        assert_status_code(create_task_response, 201, "Failed to create task")
        task_id = create_task_response.json()["id"]

        create_time_entry_response = await admin_client.post(
            "/freelance/time-entries",
            json={
                "projectId": project_id,
                "taskId": task_id,
                "entryDate": ENTRY_DATE,
                "durationMinutes": 120,
            },
        )
        assert_status_code(
            create_time_entry_response, 201, "Failed to create time entry"
        )
        return client_id, bank_payout_account_id

    @pytest.mark.asyncio
    async def test_preview_invoice_for_bank_client_returns_200(
        self, admin_client, bank_client_with_billable_hours
    ):
        client_id, payout_account_id = bank_client_with_billable_hours
        preview_invoice_response = await admin_client.post(
            "/freelance/invoices/preview",
            json={
                "clientId": client_id,
                "periodStart": PERIOD_START,
                "periodEnd": PERIOD_END,
                "payoutAccountId": payout_account_id,
            },
        )
        assert_status_code(
            preview_invoice_response,
            200,
            "Previewing a bank invoice should return 200",
        )
        logger.info("✓ POST /freelance/invoices/preview works for a bank client")

    @pytest.mark.asyncio
    async def test_create_invoice_for_bank_client_returns_201_and_is_readable(
        self, admin_client, bank_client_with_billable_hours
    ):
        client_id, payout_account_id = bank_client_with_billable_hours
        create_invoice_response = await admin_client.post(
            "/freelance/invoices",
            json={
                "clientId": client_id,
                "periodStart": PERIOD_START,
                "periodEnd": PERIOD_END,
                "payoutAccountId": payout_account_id,
            },
        )
        assert_status_code(
            create_invoice_response, 201, "Creating a bank invoice should return 201"
        )
        invoice_id = create_invoice_response.json()["id"]

        get_invoice_response = await admin_client.get(
            f"/freelance/invoices/{invoice_id}"
        )
        assert_status_code(
            get_invoice_response, 200, "The created invoice should be readable"
        )
        payout_snapshot = json.loads(get_invoice_response.json()["payoutSnapshot"])
        assert payout_snapshot["accountHolder"] == "Jane Doe"
        assert payout_snapshot["bankName"] == "E2E Bank"
        assert payout_snapshot["accountNumber"] == "123456789"
        logger.info("✓ POST /freelance/invoices stores and returns the bank snapshot")

    @pytest.mark.asyncio
    async def test_manual_payment_marks_invoice_as_paid_and_can_be_undone(
        self, admin_client, bank_client_with_billable_hours
    ):
        client_id, payout_account_id = bank_client_with_billable_hours
        create_invoice_response = await admin_client.post(
            "/freelance/invoices",
            json={
                "clientId": client_id,
                "periodStart": PERIOD_START,
                "periodEnd": PERIOD_END,
                "payoutAccountId": payout_account_id,
            },
        )
        assert_status_code(
            create_invoice_response, 201, "Creating a bank invoice should return 201"
        )
        invoice_path = f"/freelance/invoices/{create_invoice_response.json()['id']}"

        payment_methods_response = await admin_client.get(
            "/freelance/invoices/payment-methods"
        )
        assert_status_code(
            payment_methods_response, 200, "Invoice payment methods should be listed"
        )
        cash_method_id = next(
            payment_method["id"]
            for payment_method in payment_methods_response.json()
            if payment_method["name"] == "Cash"
        )
        manual_payment = {"paymentMethodId": cash_method_id, "transactionId": "e2e-1"}

        register_payment_response = await admin_client.post(
            f"{invoice_path}/manual-payment", json=manual_payment
        )
        assert_status_code(
            register_payment_response, 200, "The manual payment should be registered"
        )
        paid_invoice = (await admin_client.get(invoice_path)).json()
        assert paid_invoice["status"] == "paid"
        assert paid_invoice["payment"]["paymentMethodName"] == "Cash"
        assert paid_invoice["payment"]["transactionId"] == "e2e-1"
        assert paid_invoice["payment"]["canBeUndone"] is True

        repeated_payment_response = await admin_client.post(
            f"{invoice_path}/manual-payment", json=manual_payment
        )
        assert_status_code(
            repeated_payment_response, 400, "A paid invoice cannot be paid again"
        )

        undo_payment_response = await admin_client.delete(
            f"{invoice_path}/manual-payment"
        )
        assert_status_code(
            undo_payment_response, 200, "The manual payment should be undone"
        )
        unpaid_invoice = (await admin_client.get(invoice_path)).json()
        assert unpaid_invoice["status"] == "generated"
        assert unpaid_invoice.get("payment") is None
        logger.info("✓ Manual invoice payments can be registered and undone")

    @pytest.mark.asyncio
    async def test_create_invoice_without_payout_account_returns_400(
        self, admin_client, bank_client_with_billable_hours
    ):
        client_id, _ = bank_client_with_billable_hours
        create_invoice_without_payout_account_response = await admin_client.post(
            "/freelance/invoices",
            json={
                "clientId": client_id,
                "periodStart": PERIOD_START,
                "periodEnd": PERIOD_END,
            },
        )
        assert_status_code(
            create_invoice_without_payout_account_response,
            400,
            "A bank invoice without a payout account should return 400",
        )
        logger.info("✓ POST /freelance/invoices requires a bank payout account")
