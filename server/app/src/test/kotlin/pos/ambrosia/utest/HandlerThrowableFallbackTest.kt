package pos.ambrosia.utest

import io.ktor.http.HttpStatusCode
import pos.ambrosia.utils.responseForThrowing
import kotlin.test.Test
import kotlin.test.assertEquals

class HandlerThrowableFallbackTest {
    @Test
    fun `maps a bare Throwable to a generic JSON body instead of leaking its message as plain text`() {
        val bareThrowableHandlerResponse =
            responseForThrowing(Error("StackOverflowError at pos.ambrosia.services.SecretsCipher.decrypt(SecretsCipher.kt:42)"))

        assertEquals(HttpStatusCode.InternalServerError, bareThrowableHandlerResponse.status)
        assertEquals("""{"message":"Internal server error"}""", bareThrowableHandlerResponse.body)
    }
}
