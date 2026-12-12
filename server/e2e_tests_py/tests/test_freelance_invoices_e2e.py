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
