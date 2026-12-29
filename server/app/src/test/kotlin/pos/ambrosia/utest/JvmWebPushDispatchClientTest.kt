package pos.ambrosia.utest

import io.ktor.server.config.MapApplicationConfig
import io.ktor.server.engine.applicationEnvironment
import kotlinx.io.files.Path
import org.junit.After
import org.junit.Before
import pos.ambrosia.services.JvmWebPushDispatchClient
import pos.ambrosia.services.JvmWebPushSender
import pos.ambrosia.services.NoopWebPushDispatchClient
import pos.ambrosia.services.SecretsStore
import pos.ambrosia.services.VapidKeys
import pos.ambrosia.services.WebPushDispatchClients
import pos.ambrosia.services.WebPushDispatchPayload
import pos.ambrosia.services.WebPushDispatchSubscription
import pos.ambrosia.utils.VapidTestKeys
import java.io.File
import java.nio.file.Files
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFalse
import kotlin.test.assertTrue

class JvmWebPushDispatchClientTest {
    private lateinit var configFile: File

    @Before
    fun setUp() {
        configFile = Files.createTempFile("jvmWebPushDispatchClientTestConfig", ".conf").toFile()
        SecretsStore.resetForTesting()
        SecretsStore.ambrosiaConfigFile = Path(configFile.absolutePath)
    }

    @After
    fun tearDown() {
        SecretsStore.resetForTesting()
        configFile.delete()
    }

    @Test
    fun `factory uses noop client when push dispatch is not configured`() {
        val environment = applicationEnvironment { config = MapApplicationConfig() }

        val client = WebPushDispatchClients.fromEnvironment(environment)

        assertTrue(client is NoopWebPushDispatchClient)
    }

    @Test
    fun `factory uses noop client when web push is disabled`() {
        val environment =
            applicationEnvironment {
                config =
                    MapApplicationConfig(
                        "web-push.enabled" to "false",
                    )
            }

        val client = WebPushDispatchClients.fromEnvironment(environment)

        assertTrue(client is NoopWebPushDispatchClient)
    }

    @Test
    fun `factory uses noop client when VAPID config is incomplete`() {
        val vapidKeys = VapidTestKeys.generateVapidKeys()
        val environment =
            applicationEnvironment {
                config =
                    MapApplicationConfig(
                        "web-push.vapid-public-key" to vapidKeys.publicKey,
                        "web-push.vapid-subject" to vapidKeys.subject,
                    )
            }

        val client = WebPushDispatchClients.fromEnvironment(environment)

        assertTrue(client is NoopWebPushDispatchClient)
    }

    @Test
    fun `factory uses JVM dispatcher when web push is enabled and VAPID is configured`() {
        val vapidKeys = VapidTestKeys.generateVapidKeys()
        configFile.writeText("web-push-vapid-private-key=${vapidKeys.privateKey}\n")
        val environment =
            applicationEnvironment {
                config =
                    MapApplicationConfig(
                        "web-push.enabled" to "true",
                        "web-push.vapid-public-key" to vapidKeys.publicKey,
                        "web-push.vapid-subject" to vapidKeys.subject,
                    )
            }

        val client = WebPushDispatchClients.fromEnvironment(environment)

        assertTrue(client is JvmWebPushDispatchClient)
    }

    @Test
    fun `send returns status from JVM sender`() {
        val client = jvmClient(statusCode = 201)

        val deliveryOutcome = client.send(validSubscription(), validPayload())

        assertEquals(201, deliveryOutcome.statusCode)
        assertFalse(deliveryOutcome.shouldRevokeSubscription)
    }

    @Test
    fun `send marks expired subscriptions for revocation`() {
        val client = jvmClient(statusCode = 410)

        val deliveryOutcome = client.send(validSubscription(), validPayload())

        assertEquals(410, deliveryOutcome.statusCode)
        assertTrue(deliveryOutcome.shouldRevokeSubscription)
    }

    @Test
    fun `send treats sender errors as best effort failures`() {
        val client =
            JvmWebPushDispatchClient(
                vapidKeys = testVapidKeys(),
                webPushSender =
                    JvmWebPushSender {
                        throw RuntimeException("network unavailable")
                    },
            )

        val deliveryOutcome = client.send(validSubscription(), validPayload())

        assertEquals(null, deliveryOutcome.statusCode)
        assertFalse(deliveryOutcome.shouldRevokeSubscription)
    }

    private fun jvmClient(statusCode: Int): JvmWebPushDispatchClient =
        JvmWebPushDispatchClient(
            vapidKeys = testVapidKeys(),
            webPushSender =
                JvmWebPushSender { notification ->
                    assertEquals("https://updates.push.example.test/subscription-id", notification.endpoint)
                    assertTrue(notification.hasPayload())
                    assertEquals(
                        """{"type":"admin_activity","title":"Ambrosia","body":"Ada sent a wallet payment"}""",
                        notification.payload.decodeToString(),
                    )
                    assertEquals(60, notification.ttl)
                    statusCode
                },
        )

    private fun validPayload(): WebPushDispatchPayload =
        WebPushDispatchPayload(
            title = "Ambrosia",
            body = "Ada sent a wallet payment",
        )

    private fun validSubscription(): WebPushDispatchSubscription {
        val authSecret = VapidTestKeys.base64Url(ByteArray(16) { it.toByte() })
        return WebPushDispatchSubscription(
            endpoint = "https://updates.push.example.test/subscription-id",
            p256dh = VapidTestKeys.generateP256PublicKey(),
            auth = authSecret,
        )
    }

    private fun testVapidKeys(): VapidKeys =
        VapidKeys(
            publicKey = VapidTestKeys.generateP256PublicKey(),
            privateKey = VapidTestKeys.base64Url(ByteArray(32) { (it + 1).toByte() }),
            subject = "mailto:test@ambrosia.local",
        )
}
