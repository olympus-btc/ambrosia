package pos.ambrosia.utest

import com.auth0.jwt.JWT
import com.auth0.jwt.algorithms.Algorithm
import io.ktor.server.engine.applicationEnvironment
import org.jetbrains.exposed.v1.jdbc.transactions.transaction
import org.junit.After
import org.junit.Before
import pos.ambrosia.db.tables.UserEntity
import pos.ambrosia.models.AuthResponse
import pos.ambrosia.services.TokenService
import pos.ambrosia.utils.ExposedTestDb
import pos.ambrosia.utils.SecretsCipher
import pos.ambrosia.utils.confirmationTokenConfig
import pos.ambrosia.utils.testJwtConfig
import java.io.File
import java.security.MessageDigest
import java.util.Date
import java.util.UUID
import java.util.concurrent.TimeUnit
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFalse
import kotlin.test.assertNotNull
import kotlin.test.assertNull
import kotlin.test.assertTrue

class TokenServiceTest {
    private val environment =
        applicationEnvironment {
            config = testJwtConfig()
        }
    private val tokenService = TokenService(environment)
    private lateinit var databaseFile: File

    private fun confirmationTokenService(secret: String): TokenService =
        TokenService(applicationEnvironment { config = confirmationTokenConfig(secret) })

    private fun seedRefreshTokenUser(
        name: String = "refresh-user",
        email: String? = null,
        phone: String? = null,
    ): AuthResponse {
        val fieldEncryptionKey = SecretsCipher.deriveFieldEncryptionKey(testJwtConfig().property("secret").getString())
        val userId =
            ExposedTestDb.seedUser(
                name,
                email = SecretsCipher.encryptOrNull(email, fieldEncryptionKey),
                phone = SecretsCipher.encryptOrNull(phone, fieldEncryptionKey),
            )
        return AuthResponse(id = userId, name = name, role = "role", isAdmin = false)
    }

    @Before
    fun setUp() {
        databaseFile = ExposedTestDb.connect()
    }

    @After
    fun tearDown() {
        ExposedTestDb.cleanup(databaseFile)
    }

    @Test
    fun `generateWalletAccessToken persists token and expires in about 5 minutes`() {
        val userId = ExposedTestDb.seedUser("wallet-user")

        val walletAccessToken = tokenService.generateWalletAccessToken(userId)

        val storedWalletToken = transaction { UserEntity.findById(UUID.fromString(userId))?.walletToken }
        assertNotNull(storedWalletToken)
        assertTrue(storedWalletToken == walletAccessToken)

        val expiresAt = JWT.decode(walletAccessToken).expiresAt
        val now = System.currentTimeMillis()
        assertTrue(expiresAt.after(Date(now + TimeUnit.MINUTES.toMillis(4))))
        assertTrue(expiresAt.before(Date(now + TimeUnit.MINUTES.toMillis(5) + TimeUnit.SECONDS.toMillis(1))))
    }

    @Test
    fun `generateBackupProgressToken embeds scope, userId, and operationId and expires in about 2 minutes`() {
        val userId = ExposedTestDb.seedUser("progress-user")

        val progressToken = tokenService.generateBackupProgressToken(userId, "operation-1")

        val decodedJWT = JWT.decode(progressToken)
        assertTrue(decodedJWT.getClaim("scope").asString() == "backup_progress")
        assertTrue(decodedJWT.getClaim("userId").asString() == userId)
        assertTrue(decodedJWT.getClaim("operationId").asString() == "operation-1")

        val now = System.currentTimeMillis()
        assertTrue(decodedJWT.expiresAt.after(Date(now + TimeUnit.MINUTES.toMillis(1))))
        assertTrue(decodedJWT.expiresAt.before(Date(now + TimeUnit.MINUTES.toMillis(2) + TimeUnit.SECONDS.toMillis(1))))
    }

    @Test
    fun `getUserIdFromBackupProgressToken returns the userId when the token and operationId match`() {
        val userId = ExposedTestDb.seedUser("progress-user")
        val progressToken = tokenService.generateBackupProgressToken(userId, "operation-1")

        val resolvedUserId = tokenService.getUserIdFromBackupProgressToken(progressToken, "operation-1")

        assertTrue(resolvedUserId == userId)
    }

    @Test
    fun `getUserIdFromBackupProgressToken returns null when the operationId does not match`() {
        val userId = ExposedTestDb.seedUser("progress-user")
        val progressToken = tokenService.generateBackupProgressToken(userId, "operation-1")

        val resolvedUserId = tokenService.getUserIdFromBackupProgressToken(progressToken, "operation-2")

        assertNull(resolvedUserId)
    }

    @Test
    fun `getUserIdFromBackupProgressToken returns null for a token with a different scope`() {
        val userId = ExposedTestDb.seedUser("progress-user")
        val walletAccessToken = tokenService.generateWalletAccessToken(userId)

        val resolvedUserId = tokenService.getUserIdFromBackupProgressToken(walletAccessToken, "operation-1")

        assertNull(resolvedUserId)
    }

    @Test
    fun `generateBackupConfirmationToken embeds scope and operationId and expires in about 4 hours`() {
        val confirmationToken = confirmationTokenService("confirmation-secret").generateBackupConfirmationToken("operation-1")

        val decodedJWT = JWT.decode(confirmationToken)
        assertTrue(decodedJWT.getClaim("scope").asString() == "backup_confirmation")
        assertTrue(decodedJWT.getClaim("operationId").asString() == "operation-1")

        val now = System.currentTimeMillis()
        assertTrue(decodedJWT.expiresAt.after(Date(now + TimeUnit.HOURS.toMillis(3))))
        assertTrue(decodedJWT.expiresAt.before(Date(now + TimeUnit.HOURS.toMillis(4) + TimeUnit.SECONDS.toMillis(1))))
    }

    @Test
    fun `isBackupConfirmationTokenValid returns true when the token and operationId match`() {
        val confirmationToken = confirmationTokenService("confirmation-secret").generateBackupConfirmationToken("operation-1")

        val isBackupConfirmationTokenValid =
            TokenService.isBackupConfirmationTokenValid("confirmation-secret", confirmationToken, "operation-1")

        assertTrue(isBackupConfirmationTokenValid)
    }

    @Test
    fun `isBackupConfirmationTokenValid returns false when the operationId does not match`() {
        val confirmationToken = confirmationTokenService("confirmation-secret").generateBackupConfirmationToken("operation-1")

        val isBackupConfirmationTokenValid =
            TokenService.isBackupConfirmationTokenValid("confirmation-secret", confirmationToken, "operation-2")

        assertFalse(isBackupConfirmationTokenValid)
    }

    @Test
    fun `isBackupConfirmationTokenValid returns false for a token with a different scope`() {
        val progressToken = confirmationTokenService("confirmation-secret").generateBackupProgressToken("user-1", "operation-1")

        val isBackupConfirmationTokenValid =
            TokenService.isBackupConfirmationTokenValid("confirmation-secret", progressToken, "operation-1")

        assertFalse(isBackupConfirmationTokenValid)
    }

    @Test
    fun `isBackupConfirmationTokenValid returns false when the token was signed with a different secret`() {
        val confirmationToken = confirmationTokenService("confirmation-secret").generateBackupConfirmationToken("operation-1")

        val isBackupConfirmationTokenValid =
            TokenService.isBackupConfirmationTokenValid("a-different-secret", confirmationToken, "operation-1")

        assertFalse(isBackupConfirmationTokenValid)
    }

    @Test
    fun `isBackupConfirmationTokenValid returns false for a token signed with the raw secret instead of the derived key`() {
        val rawSecretSignedToken =
            JWT
                .create()
                .withAudience(TokenService.JWT_AUDIENCE)
                .withIssuer(TokenService.JWT_ISSUER)
                .withClaim("scope", "backup_confirmation")
                .withClaim("operationId", "operation-1")
                .withExpiresAt(Date(System.currentTimeMillis() + TimeUnit.HOURS.toMillis(4)))
                .sign(Algorithm.HMAC256("confirmation-secret"))

        val isBackupConfirmationTokenValid =
            TokenService.isBackupConfirmationTokenValid("confirmation-secret", rawSecretSignedToken, "operation-1")

        assertFalse(isBackupConfirmationTokenValid)
    }

    @Test
    fun `isWalletTokenValid returns true when token matches stored value`() {
        val userId = ExposedTestDb.seedUser("wallet-user")
        val walletAccessToken = tokenService.generateWalletAccessToken(userId)

        val isWalletTokenValid = tokenService.isWalletTokenValid(userId, walletAccessToken)

        assertTrue(isWalletTokenValid)
    }

    @Test
    fun `isWalletTokenValid returns false when token does not match`() {
        val userId = ExposedTestDb.seedUser("wallet-user")
        tokenService.generateWalletAccessToken(userId)

        val isWalletTokenValid = tokenService.isWalletTokenValid(userId, "stale-token")

        assertFalse(isWalletTokenValid)
    }

    @Test
    fun `revokeWalletToken clears the stored wallet token`() {
        val userId = ExposedTestDb.seedUser("wallet-user")
        tokenService.generateWalletAccessToken(userId)

        tokenService.revokeWalletToken(userId)

        val storedWalletToken = transaction { UserEntity.findById(UUID.fromString(userId))?.walletToken }
        assertNull(storedWalletToken)
    }

    @Test
    fun `revokeAllWalletTokens clears wallet tokens for every user`() {
        val firstUserId = ExposedTestDb.seedUser("wallet-user-1")
        val secondUserId = ExposedTestDb.seedUser("wallet-user-2")
        tokenService.generateWalletAccessToken(firstUserId)
        tokenService.generateWalletAccessToken(secondUserId)

        tokenService.revokeAllWalletTokens()

        val firstStoredWalletToken = transaction { UserEntity.findById(UUID.fromString(firstUserId))?.walletToken }
        val secondStoredWalletToken = transaction { UserEntity.findById(UUID.fromString(secondUserId))?.walletToken }
        assertNull(firstStoredWalletToken)
        assertNull(secondStoredWalletToken)
    }

    @Test
    fun `generateRefreshToken persists a SHA-256 hash of the token, not the raw token`() {
        val seededUser = seedRefreshTokenUser()

        val refreshToken = tokenService.generateRefreshToken(seededUser)

        val expectedRefreshTokenHash =
            MessageDigest
                .getInstance("SHA-256")
                .digest(refreshToken.toByteArray(Charsets.UTF_8))
                .joinToString("") { "%02x".format(it) }
        val storedRefreshTokenHash = transaction { UserEntity.findById(UUID.fromString(seededUser.id))?.refreshToken }
        assertEquals(expectedRefreshTokenHash, storedRefreshTokenHash)
    }

    @Test
    fun `validateRefreshToken returns true for a freshly generated refresh token`() {
        val seededUser = seedRefreshTokenUser()
        val refreshToken = tokenService.generateRefreshToken(seededUser)

        val isRefreshTokenValid = tokenService.validateRefreshToken(refreshToken)

        assertTrue(isRefreshTokenValid)
    }

    @Test
    fun `getUserFromRefreshToken returns the user for a freshly generated refresh token`() {
        val seededUser = seedRefreshTokenUser()
        val refreshToken = tokenService.generateRefreshToken(seededUser)

        val resolvedUser = tokenService.getUserFromRefreshToken(refreshToken)

        assertEquals(seededUser.id, resolvedUser?.id)
    }

    @Test
    fun `getUserFromRefreshToken returns the original email and phone, not the stored ciphertext`() {
        val seededUser = seedRefreshTokenUser(email = "refresh-user@example.com", phone = "+1-555-0101")
        val refreshToken = tokenService.generateRefreshToken(seededUser)

        val resolvedUser = tokenService.getUserFromRefreshToken(refreshToken)

        assertEquals("refresh-user@example.com", resolvedUser?.email)
        assertEquals("+1-555-0101", resolvedUser?.phone)
    }

    @Test
    fun `validateRefreshToken returns false for a refresh token that was already rotated`() {
        val seededUser = seedRefreshTokenUser()
        val originalRefreshToken = tokenService.generateRefreshToken(seededUser)

        tokenService.generateRefreshToken(seededUser)

        assertFalse(tokenService.validateRefreshToken(originalRefreshToken))
    }
}
