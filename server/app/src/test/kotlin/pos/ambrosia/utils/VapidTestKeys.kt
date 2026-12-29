package pos.ambrosia.utils

import org.bouncycastle.jce.provider.BouncyCastleProvider
import pos.ambrosia.services.VapidKeys
import java.math.BigInteger
import java.security.KeyPair
import java.security.KeyPairGenerator
import java.security.Security
import java.security.interfaces.ECPrivateKey
import java.security.interfaces.ECPublicKey
import java.security.spec.ECGenParameterSpec
import java.util.Base64

object VapidTestKeys {
    private const val P256_COORDINATE_BYTES = 32
    private const val UNCOMPRESSED_POINT_PREFIX: Byte = 0x04

    init {
        if (Security.getProvider(BouncyCastleProvider.PROVIDER_NAME) == null) {
            Security.addProvider(BouncyCastleProvider())
        }
    }

    fun generateVapidKeys(): VapidKeys {
        val keyPair = generateP256KeyPair()
        val publicKey = keyPair.public as ECPublicKey
        val privateKey = keyPair.private as ECPrivateKey
        return VapidKeys(
            publicKey = encodePublicKey(publicKey),
            privateKey = base64Url(privateKey.s.fixedBytes()),
            subject = "mailto:test@ambrosia.local",
        )
    }

    fun generateP256PublicKey(): String {
        val publicKey = generateP256KeyPair().public as ECPublicKey
        return encodePublicKey(publicKey)
    }

    private fun generateP256KeyPair(): KeyPair {
        val keyPairGenerator = KeyPairGenerator.getInstance("EC")
        keyPairGenerator.initialize(ECGenParameterSpec("secp256r1"))
        return keyPairGenerator.generateKeyPair()
    }

    private fun encodePublicKey(publicKey: ECPublicKey): String =
        base64Url(byteArrayOf(UNCOMPRESSED_POINT_PREFIX) + publicKey.w.affineX.fixedBytes() + publicKey.w.affineY.fixedBytes())

    private fun BigInteger.fixedBytes(): ByteArray {
        val bytes = toByteArray()
        val unsignedBytes =
            if (bytes.size > P256_COORDINATE_BYTES) {
                bytes.copyOfRange(bytes.size - P256_COORDINATE_BYTES, bytes.size)
            } else {
                bytes
            }
        return ByteArray(P256_COORDINATE_BYTES - unsignedBytes.size) + unsignedBytes
    }

    fun base64Url(bytes: ByteArray): String = Base64.getUrlEncoder().withoutPadding().encodeToString(bytes)
}
