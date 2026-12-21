package pos.ambrosia.utest

import io.ktor.server.engine.applicationEnvironment
import pos.ambrosia.utils.SecurePinProcessor
import pos.ambrosia.utils.testJwtConfig
import javax.crypto.SecretKeyFactory
import javax.crypto.spec.PBEKeySpec
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertTrue

class SecurePinProcessorTest {
    private val environment =
        applicationEnvironment {
            config = testJwtConfig()
        }

    private fun legacySchemeHash(
        pin: CharArray,
        id: String,
    ): ByteArray {
        val applicationSecret = testJwtConfig().property("secret").getString()
        val combinedSalt = applicationSecret.toByteArray(Charsets.UTF_8).plus(id.toByteArray(Charsets.UTF_8))
        val keyDerivationSpec = PBEKeySpec(pin, combinedSalt, 10000, 256)
        val secretKeyFactory = SecretKeyFactory.getInstance("PBKDF2WithHmacSHA256")
        return secretKeyFactory.generateSecret(keyDerivationSpec).encoded
    }

    @Test
    fun `hashPinForStorage then verifyPin with the same pin returns VALID_CURRENT_SCHEME`() {
        val storedHash = SecurePinProcessor.hashPinForStorage("1234".toCharArray(), "user-1", environment)

        val verificationResult = SecurePinProcessor.verifyPin("1234".toCharArray(), "user-1", storedHash, environment)

        assertEquals(SecurePinProcessor.PinVerificationResult.VALID_CURRENT_SCHEME, verificationResult)
    }

    @Test
    fun `verifyPin returns VALID_LEGACY_SCHEME_NEEDS_REHASH for a hash computed with the raw secret`() {
        val legacyHash = legacySchemeHash("1234".toCharArray(), "user-1")

        val verificationResult = SecurePinProcessor.verifyPin("1234".toCharArray(), "user-1", legacyHash, environment)

        assertEquals(SecurePinProcessor.PinVerificationResult.VALID_LEGACY_SCHEME_NEEDS_REHASH, verificationResult)
    }

    @Test
    fun `verifyPin returns INVALID for a wrong pin against the current scheme`() {
        val storedHash = SecurePinProcessor.hashPinForStorage("1234".toCharArray(), "user-1", environment)

        val verificationResult = SecurePinProcessor.verifyPin("9999".toCharArray(), "user-1", storedHash, environment)

        assertEquals(SecurePinProcessor.PinVerificationResult.INVALID, verificationResult)
    }

    @Test
    fun `verifyPin returns INVALID for a wrong pin against the legacy scheme`() {
        val legacyHash = legacySchemeHash("1234".toCharArray(), "user-1")

        val verificationResult = SecurePinProcessor.verifyPin("9999".toCharArray(), "user-1", legacyHash, environment)

        assertEquals(SecurePinProcessor.PinVerificationResult.INVALID, verificationResult)
    }

    @Test
    fun `hashPinForStorage clears the pin array after use`() {
        val pin = "1234".toCharArray()

        SecurePinProcessor.hashPinForStorage(pin, "user-1", environment)

        assertTrue(pin.all { it == Char(0) })
    }
}
