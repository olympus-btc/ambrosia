package pos.ambrosia.utest

import io.ktor.http.HttpStatusCode
import io.ktor.server.engine.embeddedServer
import io.ktor.server.netty.Netty
import io.ktor.server.response.respond
import io.ktor.server.routing.post
import io.ktor.server.routing.routing
import pos.ambrosia.services.JvmWebPushDispatchClient
import pos.ambrosia.services.WebPushDispatchPayload
import pos.ambrosia.services.WebPushDispatchSubscription
import pos.ambrosia.utils.VapidTestKeys
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFalse
import kotlin.test.assertTrue

class LibraryJvmWebPushSenderTest {
    @Test
    fun `send through the real AHC-backed sender returns the push service status code`() {
        val fakePushService = startFakePushService(port = CREATED_PORT, respondWith = HttpStatusCode.Created)
        try {
            val client = JvmWebPushDispatchClient(VapidTestKeys.generateVapidKeys())

            val deliveryOutcome = client.send(subscriptionFor(CREATED_PORT), validPayload())

            assertEquals(201, deliveryOutcome.statusCode)
            assertFalse(deliveryOutcome.shouldRevokeSubscription)
        } finally {
            fakePushService.stop()
        }
    }

    @Test
    fun `send through the real AHC-backed sender marks expired subscriptions for revocation`() {
        val fakePushService = startFakePushService(port = GONE_PORT, respondWith = HttpStatusCode.Gone)
        try {
            val client = JvmWebPushDispatchClient(VapidTestKeys.generateVapidKeys())

            val deliveryOutcome = client.send(subscriptionFor(GONE_PORT), validPayload())

            assertEquals(410, deliveryOutcome.statusCode)
            assertTrue(deliveryOutcome.shouldRevokeSubscription)
        } finally {
            fakePushService.stop()
        }
    }

    /**
     * A push service never decrypts the notification payload — it only relays the
     * encrypted bytes and replies with a status code. This fake server does the
     * same, so it behaves like a real one would.
     */
    private fun startFakePushService(
        port: Int,
        respondWith: HttpStatusCode,
    ) = embeddedServer(Netty, port = port) {
        routing {
            post("/push") {
                call.respond(respondWith)
            }
        }
    }.start(wait = false)

    private fun subscriptionFor(port: Int): WebPushDispatchSubscription {
        val authSecret = VapidTestKeys.base64Url(ByteArray(16) { it.toByte() })
        return WebPushDispatchSubscription(
            endpoint = "http://127.0.0.1:$port/push",
            p256dh = VapidTestKeys.generateP256PublicKey(),
            auth = authSecret,
        )
    }

    private fun validPayload(): WebPushDispatchPayload =
        WebPushDispatchPayload(
            title = "Ambrosia",
            body = "Ada sent a wallet payment",
        )

    private companion object {
        const val CREATED_PORT = 51743
        const val GONE_PORT = 51744
    }
}
