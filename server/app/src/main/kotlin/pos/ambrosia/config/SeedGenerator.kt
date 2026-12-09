package pos.ambrosia.config

import fr.acinq.bitcoin.MnemonicCode
import java.security.MessageDigest
import java.security.SecureRandom

object SeedGenerator {
    private const val MNEMONIC_ENTROPY_BYTE_COUNT = 32
    private val secureRandom = SecureRandom()

    fun generateSeed(): String {
        val entropy = ByteArray(MNEMONIC_ENTROPY_BYTE_COUNT)
        secureRandom.nextBytes(entropy)
        return MnemonicCode.toMnemonics(entropy).joinToString(" ")
    }

    fun generateSecureSeed(seedInput: String): String {
        val digest = MessageDigest.getInstance("SHA-256")
        val hashedSeed = digest.digest(seedInput.toByteArray())

        return hashedSeed.joinToString("") { "%02x".format(it) }
    }
}
