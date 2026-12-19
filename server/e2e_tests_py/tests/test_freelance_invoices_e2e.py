"""End-to-end tests for freelance invoices and their payments."""

import asyncio
import hashlib
import hmac
import json
import logging
import uuid
from contextlib import contextmanager

import pytest

from ambrosia.api_utils import assert_status_code
from ambrosia.auth_utils import DEFAULT_TEST_USER, login_user
from ambrosia.fake_phoenixd import FakePhoenixd
from ambrosia.http_client import AmbrosiaHttpClient
from ambrosia.test_server import AmbrosiaTestServer

logger = logging.getLogger(__name__)

PERIOD_START = "2026-01-01"
PERIOD_END = "2026-01-31"
ENTRY_DATE = "2026-01-15"

LIGHTNING_SERVER_PORT = 9166
LIGHTNING_SERVER_SSL_PORT = 9456
ONBOARDING_SERVER_PORT = 9167
ONBOARDING_SERVER_SSL_PORT = 9457
WEBHOOK_SECRET = "test-webhook-secret"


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
        [manual_invoice_payment] = paid_invoice["payments"]
        assert manual_invoice_payment["paymentMethodName"] == "Cash"
        assert manual_invoice_payment["transactionId"] == "e2e-1"
        assert manual_invoice_payment["canBeUndone"] is True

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
        assert unpaid_invoice.get("payments", []) == []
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


@pytest.fixture(scope="module")
def fake_phoenixd():
    phoenixd = FakePhoenixd()
    phoenixd.start()
    yield phoenixd
    phoenixd.stop()


@contextmanager
def run_lightning_server(fake_phoenixd, tmp_path_factory, port, ssl_port):
    """Runs an independent Ambrosia instance that talks to the fake phoenixd."""
    with pytest.MonkeyPatch.context() as environment:
        environment.setenv("PHOENIX_DATADIR", str(tmp_path_factory.mktemp("phoenix")))
        server = AmbrosiaTestServer(
            port=port,
            extra_args=(
                f"--phoenixd-url={fake_phoenixd.url} "
                f"--ssl-bind-port={ssl_port} "
                "--phoenixd-password=test-password "
                f"--phoenixd-webhook-secret={WEBHOOK_SECRET} "
                "--rate-limit-requests-per-minute=100000"
            ),
            datadir=str(tmp_path_factory.mktemp("ambrosia")),
        )
        server.start_server()
        yield server
        server.stop_server()


@pytest.fixture(scope="module")
def lightning_server(fake_phoenixd, tmp_path_factory):
    with run_lightning_server(
        fake_phoenixd,
        tmp_path_factory,
        LIGHTNING_SERVER_PORT,
        LIGHTNING_SERVER_SSL_PORT,
    ) as server:
        yield server


@pytest.fixture
def server_before_onboarding(fake_phoenixd, tmp_path_factory):
    with run_lightning_server(
        fake_phoenixd,
        tmp_path_factory,
        ONBOARDING_SERVER_PORT,
        ONBOARDING_SERVER_SSL_PORT,
    ) as server:
        yield server


async def complete_freelancer_onboarding(client, **wallet_settings):
    setup_response = await client.post(
        "/initial-setup",
        json={
            "businessType": "freelance",
            "userName": DEFAULT_TEST_USER["name"],
            "userPassword": "password123",
            "userPin": DEFAULT_TEST_USER["pin"],
            "businessName": "Test Studio",
            "businessCurrency": "USD",
            "timezone": "America/Mexico_City",
            **wallet_settings,
        },
    )
    assert setup_response.status_code in (201, 409), setup_response.text
    await login_user(client)
    return setup_response.json()


@pytest.fixture
async def freelancer_client(lightning_server):
    async with AmbrosiaHttpClient(lightning_server.server_url) as client:
        await complete_freelancer_onboarding(client)
        yield client


async def create_lightning_invoice(freelancer_client):
    unique_suffix = str(uuid.uuid4())[:8]
    currencies_response = await freelancer_client.get("/payments/currencies")
    assert_status_code(currencies_response, 200, "Failed to fetch currencies")

    async def create(path, request_body):
        create_response = await freelancer_client.post(path, json=request_body)
        assert_status_code(create_response, 201, f"Failed to create {path}")
        return create_response.json()

    client = await create(
        "/freelance/clients",
        {
            "name": f"e2e_lightning_client_{unique_suffix}",
            "currencyId": currencies_response.json()[0]["id"],
            "hourlyRateCents": 5000,
            "billingCycle": "monthly",
            "paymentMethods": ["lightning"],
        },
    )
    project = await create(
        f"/freelance/clients/{client['id']}/projects",
        {"name": f"e2e_project_{unique_suffix}", "status": "in_progress"},
    )
    task = await create("/freelance/tasks", {"name": f"e2e_task_{unique_suffix}"})
    await create(
        "/freelance/time-entries",
        {
            "projectId": project["id"],
            "taskId": task["id"],
            "entryDate": ENTRY_DATE,
            "durationMinutes": 120,
        },
    )
    return await create(
        "/freelance/invoices",
        {
            "clientId": client["id"],
            "periodStart": PERIOD_START,
            "periodEnd": PERIOD_END,
            "exchangeRate": 100000.0,
            "exchangeRateCurrency": "USD",
        },
    )


class TestFreelanceLightningInvoicePayments:
    """The payment notified by phoenixd marks its freelance invoice as paid."""

    @pytest.fixture
    async def lightning_invoice(self, freelancer_client):
        return await create_lightning_invoice(freelancer_client)

    @staticmethod
    async def send_webhook(client, payment_event, webhook_secret=WEBHOOK_SECRET):
        webhook_body = json.dumps(payment_event)
        signature = hmac.new(
            webhook_secret.encode(), webhook_body.encode(), hashlib.sha256
        ).hexdigest()
        return await client.post(
            "/webhook/phoenixd",
            content=webhook_body,
            headers={
                "Content-Type": "application/json",
                "X-Phoenix-Signature": signature,
            },
        )

    @staticmethod
    async def get_invoice(client, invoice_id):
        invoice_response = await client.get(f"/freelance/invoices/{invoice_id}")
        assert_status_code(invoice_response, 200, "The invoice should be readable")
        return invoice_response.json()

    @classmethod
    async def wait_until_paid(cls, client, invoice_id):
        for _ in range(20):
            invoice = await cls.get_invoice(client, invoice_id)
            if invoice["status"] == "paid":
                break
            await asyncio.sleep(0.5)
        return invoice

    @staticmethod
    async def get_invoice_notifications(client, invoice_id):
        notifications_response = await client.get("/admin/notifications")
        assert_status_code(
            notifications_response, 200, "The notifications should be readable"
        )
        return [
            notification
            for notification in notifications_response.json()
            if json.loads(notification["metadataJson"]).get("invoiceId") == invoice_id
        ]

    @pytest.mark.asyncio
    async def test_webhook_marks_the_invoice_as_paid_only_once(
        self, freelancer_client, fake_phoenixd, lightning_invoice
    ):
        assert lightning_invoice["status"] == "generated"
        payment_event = fake_phoenixd.receive_payment(lightning_invoice["paymentHash"])

        for _ in range(2):
            webhook_response = await self.send_webhook(freelancer_client, payment_event)
            assert_status_code(webhook_response, 200, "The webhook should be accepted")

        paid_invoice = await self.get_invoice(
            freelancer_client, lightning_invoice["id"]
        )
        assert paid_invoice["status"] == "paid"
        [invoice_payment] = paid_invoice["payments"]
        assert invoice_payment["paymentMethodName"] == "BTC"
        assert invoice_payment["canBeUndone"] is False

        [notification] = await self.get_invoice_notifications(
            freelancer_client, lightning_invoice["id"]
        )
        assert notification["type"] == "wallet.invoice.paid"
        logger.info("✓ The phoenixd webhook marks the invoice as paid once")

    @pytest.mark.asyncio
    async def test_webhook_records_a_second_payment_for_a_manually_paid_invoice(
        self, freelancer_client, fake_phoenixd, lightning_invoice
    ):
        payment_methods_response = await freelancer_client.get(
            "/freelance/invoices/payment-methods"
        )
        cash_method_id = next(
            payment_method["id"]
            for payment_method in payment_methods_response.json()
            if payment_method["name"] == "Cash"
        )
        manual_payment_path = (
            f"/freelance/invoices/{lightning_invoice['id']}/manual-payment"
        )
        manual_payment_response = await freelancer_client.post(
            manual_payment_path, json={"paymentMethodId": cash_method_id}
        )
        assert_status_code(
            manual_payment_response, 200, "The manual payment should be registered"
        )

        payment_event = fake_phoenixd.receive_payment(lightning_invoice["paymentHash"])
        await self.send_webhook(freelancer_client, payment_event)

        paid_twice_invoice = await self.get_invoice(
            freelancer_client, lightning_invoice["id"]
        )
        assert [
            payment["paymentMethodName"] for payment in paid_twice_invoice["payments"]
        ] == ["Cash", "BTC"]
        [notification] = await self.get_invoice_notifications(
            freelancer_client, lightning_invoice["id"]
        )
        assert notification["type"] == "wallet.invoice.paid_twice"
        assert notification["status"] == "warning"

        undo_response = await freelancer_client.delete(manual_payment_path)
        assert_status_code(undo_response, 200, "The manual payment should be undone")
        invoice_after_undo = undo_response.json()
        assert invoice_after_undo["status"] == "paid"
        assert len(invoice_after_undo["payments"]) == 1
        logger.info("✓ A double payment keeps both payments and warns the freelancer")

    @pytest.mark.asyncio
    async def test_webhook_with_an_invalid_signature_does_not_pay_the_invoice(
        self, freelancer_client, fake_phoenixd, lightning_invoice
    ):
        payment_event = {
            "type": "payment_received",
            "amountSat": 1,
            "paymentHash": lightning_invoice["paymentHash"],
        }
        webhook_response = await self.send_webhook(
            freelancer_client, payment_event, webhook_secret="wrong-secret"
        )
        assert_status_code(webhook_response, 401, "The webhook should be rejected")

        unpaid_invoice = await self.get_invoice(
            freelancer_client, lightning_invoice["id"]
        )
        assert unpaid_invoice["status"] == "generated"
        logger.info("✓ An unsigned webhook does not pay the invoice")

    @pytest.mark.asyncio
    async def test_payment_received_while_the_server_is_off_is_registered_on_startup(
        self, lightning_server, freelancer_client, fake_phoenixd, lightning_invoice
    ):
        lightning_server.stop_server()
        fake_phoenixd.receive_payment(lightning_invoice["paymentHash"])
        lightning_server.start_server()

        await login_user(freelancer_client)
        paid_invoice = await self.wait_until_paid(
            freelancer_client, lightning_invoice["id"]
        )

        assert paid_invoice["status"] == "paid"
        assert len(paid_invoice["payments"]) == 1
        [notification] = await self.get_invoice_notifications(
            freelancer_client, lightning_invoice["id"]
        )
        assert notification["type"] == "wallet.invoice.paid"
        logger.info("✓ A payment missed by the webhook is registered on startup")

    @pytest.mark.asyncio
    async def test_remote_phoenixd_configured_in_onboarding_notifies_payments_without_a_restart(
        self, server_before_onboarding, fake_phoenixd
    ):
        async with AmbrosiaHttpClient(server_before_onboarding.server_url) as client:
            onboarding_result = await complete_freelancer_onboarding(
                client,
                phoenixdRemote=True,
                phoenixdUrl=fake_phoenixd.url,
                phoenixdPassword="test-password",
            )
            assert onboarding_result["phoenixdRemoteSaved"] is True
            invoice = await create_lightning_invoice(client)
            assert fake_phoenixd.wait_for_event_listener(timeout_seconds=10), (
                "The server should listen to the remote phoenixd payments"
            )

            fake_phoenixd.receive_payment(invoice["paymentHash"])

            paid_invoice = await self.wait_until_paid(client, invoice["id"])
            assert paid_invoice["status"] == "paid"
            [notification] = await self.get_invoice_notifications(client, invoice["id"])
            assert notification["type"] == "wallet.invoice.paid"
        logger.info("✓ A remote phoenixd set in onboarding notifies its payments")
