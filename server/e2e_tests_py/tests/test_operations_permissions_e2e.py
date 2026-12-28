"""End-to-end permission enforcement tests for operations endpoints."""

import logging

import pytest

from ambrosia.api_utils import assert_status_code

logger = logging.getLogger(__name__)

DUMMY_ID = "00000000-0000-0000-0000-000000000000"
BASELINE_PERMISSIONS = ["wallet_read"]


class TestPaymentsPermissions:
    """Permission enforcement tests for /payments."""

    @pytest.mark.asyncio
    async def test_payments_read_required_for_get(self, client_factory):
        """GET /payments returns 403 without payments_read permission."""
        no_perm = await client_factory(permissions=BASELINE_PERMISSIONS)
        assert_status_code(await no_perm.get("/payments"), 403)

        with_perm = await client_factory(permissions=["payments_read"])
        assert (await with_perm.get("/payments")).status_code != 403
        logger.info("✓ payments_read correctly gates GET /payments")

    @pytest.mark.asyncio
    async def test_payments_delete_required_for_delete(self, client_factory):
        """DELETE /payments/{id} returns 403 without payments_delete permission."""
        no_perm = await client_factory(permissions=BASELINE_PERMISSIONS)
        assert_status_code(await no_perm.delete(f"/payments/{DUMMY_ID}"), 403)

        with_perm = await client_factory(permissions=["payments_delete"])
        assert (await with_perm.delete(f"/payments/{DUMMY_ID}")).status_code != 403
        logger.info("✓ payments_delete correctly gates DELETE /payments/{id}")


class TestShiftsPermissions:
    """Permission enforcement tests for /shifts."""

    @pytest.mark.asyncio
    async def test_shifts_read_required_for_get(self, client_factory):
        """GET /shifts returns 403 without shifts_read permission."""
        no_perm = await client_factory(permissions=BASELINE_PERMISSIONS)
        assert_status_code(await no_perm.get("/shifts"), 403)

        with_perm = await client_factory(permissions=["shifts_read"])
        assert (await with_perm.get("/shifts")).status_code != 403
        logger.info("✓ shifts_read correctly gates GET /shifts")

    @pytest.mark.asyncio
    async def test_shifts_create_required_for_post(self, client_factory):
        """POST /shifts returns 403 without shifts_create permission."""
        no_perm = await client_factory(permissions=BASELINE_PERMISSIONS)
        assert_status_code(await no_perm.post("/shifts", json={}), 403)

        with_perm = await client_factory(permissions=["shifts_create"])
        assert (await with_perm.post("/shifts", json={})).status_code != 403
        logger.info("✓ shifts_create correctly gates POST /shifts")

    @pytest.mark.asyncio
    async def test_shifts_update_required_for_put(self, client_factory):
        """PUT /shifts/{id} returns 403 without shifts_update permission."""
        no_perm = await client_factory(permissions=BASELINE_PERMISSIONS)
        assert_status_code(await no_perm.put(f"/shifts/{DUMMY_ID}", json={}), 403)

        with_perm = await client_factory(permissions=["shifts_update"])
        assert (await with_perm.put(f"/shifts/{DUMMY_ID}", json={})).status_code != 403
        logger.info("✓ shifts_update correctly gates PUT /shifts/{id}")

    @pytest.mark.asyncio
    async def test_shifts_delete_required_for_delete(self, client_factory):
        """DELETE /shifts/{id} returns 403 without shifts_delete permission."""
        no_perm = await client_factory(permissions=BASELINE_PERMISSIONS)
        assert_status_code(await no_perm.delete(f"/shifts/{DUMMY_ID}"), 403)

        with_perm = await client_factory(permissions=["shifts_delete"])
        assert (await with_perm.delete(f"/shifts/{DUMMY_ID}")).status_code != 403
        logger.info("✓ shifts_delete correctly gates DELETE /shifts/{id}")
