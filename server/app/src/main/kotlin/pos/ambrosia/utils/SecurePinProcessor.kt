package pos.ambrosia.utils

import io.ktor.server.application.ApplicationEnvironment
import io.ktor.utils.io.core.toByteArray
import pos.ambrosia.config.AppConfig
import pos.ambrosia.logger
import java.security.MessageDigest
import java.util.Base64
import javax.crypto.SecretKeyFactory
import javax.crypto.spec.PBEKeySpec

object SecurePinProcessor {
    enum class PinVerificationResult {
        VALID_CURRENT_SCHEME,
        VALID_LEGACY_SCHEME_NEEDS_REHASH,
        INVALID,
    }

    private fun readApplicationSecret(env: ApplicationEnvironment): String {
        val applicationSecret = env.config.property("secret").getString()
        if (applicationSecret.isNullOrBlank()) {
            throw IllegalStateException(
                "Application secret not found in configuration or is empty. Cannot proceed securely.",
            )
        }
        return applicationSecret
    }

    private val HASH_ALGORITHM = "PBKDF2WithHmacSHA256"
    private const val ITERATION_COUNT = 10000
    private const val KEY_LENGTH = 256

    private fun hashPin(
        pin: CharArray,
        id: String,
        pepperBytes: ByteArray,
    ): ByteArray {
        val combinedSalt = pepperBytes.plus(id.toByteArray(Charsets.UTF_8))
        val keyDerivationSpec = PBEKeySpec(pin, combinedSalt, ITERATION_COUNT, KEY_LENGTH)
        val secretKeyFactory = SecretKeyFactory.getInstance(HASH_ALGORITHM)
        return secretKeyFactory.generateSecret(keyDerivationSpec).encoded
    }

    fun hashPinForStorage(
        pin: CharArray,
        id: String,
        env: ApplicationEnvironment,
    ): ByteArray {
        try {
            val applicationSecret = readApplicationSecret(env)
            val pinPepperKey = SecretsCipher.derivePinPepperKey(applicationSecret)
            val pinHash = hashPin(pin, id, pinPepperKey)

            pin.fill('\u0000')
            return pinHash
        } catch (e: Exception) {
            throw RuntimeException("Error al hashear el PIN con la clave maestra", e)
        }
    }

    fun verifyPin(
        enteredPin: CharArray,
        id: String,
        storedHash: ByteArray,
        env: ApplicationEnvironment,
    ): PinVerificationResult {
        val applicationSecret = readApplicationSecret(env)

        val currentSchemeHash = hashPin(enteredPin, id, SecretsCipher.derivePinPepperKey(applicationSecret))
        if (MessageDigest.isEqual(currentSchemeHash, storedHash)) {
            return PinVerificationResult.VALID_CURRENT_SCHEME
        }

        val legacySchemeHash = hashPin(enteredPin, id, applicationSecret.toByteArray(Charsets.UTF_8))
        return if (MessageDigest.isEqual(legacySchemeHash, storedHash)) {
            PinVerificationResult.VALID_LEGACY_SCHEME_NEEDS_REHASH
        } else {
            PinVerificationResult.INVALID
        }
    }

    fun byteArrayToBase64(byteArray: ByteArray): String = Base64.getEncoder().encodeToString(byteArray)

    fun base64ToByteArray(base64String: String): ByteArray = Base64.getDecoder().decode(base64String)
}
