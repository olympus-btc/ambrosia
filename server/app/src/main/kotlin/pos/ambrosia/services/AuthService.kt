package pos.ambrosia.services

import io.ktor.server.application.ApplicationEnvironment
import org.jetbrains.exposed.v1.core.and
import org.jetbrains.exposed.v1.core.eq
import org.jetbrains.exposed.v1.jdbc.transactions.transaction
import pos.ambrosia.db.tables.RoleEntity
import pos.ambrosia.db.tables.UserEntity
import pos.ambrosia.db.tables.UsersTable
import pos.ambrosia.models.AuthResponse
import pos.ambrosia.utils.MissingRoleException
import pos.ambrosia.utils.SecretsCipher
import pos.ambrosia.utils.SecurePinProcessor
import java.util.UUID

class AuthService(
    private val env: ApplicationEnvironment,
) {
    private val fieldEncryptionKey by lazy { SecretsCipher.deriveFieldEncryptionKey(env.config.property("secret").getString()) }

    private fun resolvePinVerification(
        pinVerificationResult: SecurePinProcessor.PinVerificationResult,
        pin: CharArray,
        id: String,
        persistRehash: (String) -> Unit,
    ): Boolean {
        when (pinVerificationResult) {
            SecurePinProcessor.PinVerificationResult.INVALID -> {
                pin.fill('\u0000')
                return false
            }

            SecurePinProcessor.PinVerificationResult.VALID_LEGACY_SCHEME_NEEDS_REHASH -> {
                persistRehash(SecurePinProcessor.byteArrayToBase64(SecurePinProcessor.hashPinForStorage(pin, id, env)))
            }

            SecurePinProcessor.PinVerificationResult.VALID_CURRENT_SCHEME -> {
                pin.fill('\u0000')
            }
        }
        return true
    }

    fun authenticateUser(
        name: String,
        pin: CharArray,
    ): AuthResponse? =
        transaction {
            val user =
                UserEntity
                    .find { (UsersTable.name eq name) and (UsersTable.isDeleted eq false) }
                    .firstOrNull() ?: return@transaction null

            val userId = user.id.value.toString()
            val pinVerificationResult =
                SecurePinProcessor.verifyPin(
                    pin,
                    userId,
                    SecurePinProcessor.base64ToByteArray(user.pin),
                    env,
                )

            val isPinValid = resolvePinVerification(pinVerificationResult, pin, userId) { user.pin = it }
            if (!isPinValid) return@transaction null

            val role =
                user.roleId
                    ?.let { RoleEntity.findById(it.value) }
                    ?.takeIf { !it.isDeleted }
                    ?: throw MissingRoleException()

            AuthResponse(
                id = userId,
                name = user.name,
                role = role.role,
                roleId = role.id.value.toString(),
                isAdmin = role.isAdmin,
                email = SecretsCipher.decryptOrNull(user.email, fieldEncryptionKey),
                phone = SecretsCipher.decryptOrNull(user.phone, fieldEncryptionKey),
            )
        }

    fun authenticateUserPin(
        userId: String,
        pin: CharArray,
    ): Boolean =
        transaction {
            val user =
                UserEntity
                    .findById(UUID.fromString(userId))
                    ?.takeIf { !it.isDeleted }
                    ?: return@transaction false

            val storedHash = SecurePinProcessor.base64ToByteArray(user.pin)

            val pinVerificationResult =
                SecurePinProcessor.verifyPin(
                    pin,
                    userId,
                    storedHash,
                    env,
                )

            resolvePinVerification(pinVerificationResult, pin, userId) { user.pin = it }
        }

    fun authenticateByRole(
        userId: String,
        rolePassword: CharArray,
    ): Boolean =
        transaction {
            val user =
                UserEntity
                    .findById(UUID.fromString(userId))
                    ?.takeIf { !it.isDeleted }
                    ?: return@transaction false

            val role =
                user.roleId
                    ?.let { RoleEntity.findById(it.value) }
                    ?: return@transaction false

            val storedHash =
                SecurePinProcessor.base64ToByteArray(
                    role.password ?: return@transaction false,
                )

            val roleId = role.id.value.toString()
            val pinVerificationResult =
                SecurePinProcessor.verifyPin(
                    rolePassword,
                    roleId,
                    storedHash,
                    env,
                )

            resolvePinVerification(pinVerificationResult, rolePassword, roleId) { role.password = it }
        }
}
