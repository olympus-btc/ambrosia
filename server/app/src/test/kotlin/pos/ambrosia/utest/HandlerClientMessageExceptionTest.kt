package pos.ambrosia.utest

import io.ktor.http.HttpStatusCode
import pos.ambrosia.utils.InvalidCurrentUserPinException
import pos.ambrosia.utils.ProductIsBundleComponentException
import pos.ambrosia.utils.ResourceNotFoundException
import pos.ambrosia.utils.responseForThrowing
import kotlin.test.Test
import kotlin.test.assertEquals

class HandlerClientMessageExceptionTest {
    @Test
    fun `maps ResourceNotFoundException to its own statusCode and message via the shared ClientMessageException handler`() {
        val resourceNotFoundHandlerResponse = responseForThrowing(ResourceNotFoundException("Order abc-123 not found"))

        assertEquals(HttpStatusCode.NotFound, resourceNotFoundHandlerResponse.status)
        assertEquals("""{"message":"Order abc-123 not found"}""", resourceNotFoundHandlerResponse.body)
    }

    @Test
    fun `maps InvalidCurrentUserPinException to its own statusCode and message via the shared ClientMessageException handler`() {
        val invalidCurrentUserPinHandlerResponse = responseForThrowing(InvalidCurrentUserPinException("Current PIN is incorrect"))

        assertEquals(HttpStatusCode.Forbidden, invalidCurrentUserPinHandlerResponse.status)
        assertEquals("""{"message":"Current PIN is incorrect"}""", invalidCurrentUserPinHandlerResponse.body)
    }

    @Test
    fun `maps ProductIsBundleComponentException to 409 with a message built from the business's own bundle names`() {
        val productIsBundleComponentHandlerResponse =
            responseForThrowing(ProductIsBundleComponentException(listOf("Combo Deluxe", "Combo Familiar")))

        assertEquals(HttpStatusCode.Conflict, productIsBundleComponentHandlerResponse.status)
        assertEquals(
            """{"message":"Product is a component of bundles: Combo Deluxe, Combo Familiar"}""",
            productIsBundleComponentHandlerResponse.body,
        )
    }
}
