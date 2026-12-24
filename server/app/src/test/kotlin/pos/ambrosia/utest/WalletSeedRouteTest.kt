package pos.ambrosia.utest

import io.ktor.client.request.header
import io.ktor.client.request.post
import io.ktor.client.request.setBody
import io.ktor.client.statement.bodyAsText
import io.ktor.http.ContentType
import io.ktor.http.HttpHeaders
import io.ktor.http.HttpStatusCode
import io.ktor.http.contentType
import io.ktor.serialization.kotlinx.json.json
import io.ktor.server.application.Application
import io.ktor.server.application.install
import io.ktor.server.config.MapApplicationConfig
import io.ktor.server.engine.applicationEnvironment
import io.ktor.server.plugins.contentnegotiation.ContentNegotiation
import io.ktor.server.routing.route
import io.ktor.server.routing.routing
import io.ktor.server.testing.testApplication
import org.junit.After
import org.junit.Before
import pos.ambrosia.api.handler
import pos.ambrosia.api.wallet
import pos.ambrosia.configureAuthentication
import pos.ambrosia.models.AuthResponse
import pos.ambrosia.services.ActiveLightningBackend
import pos.ambrosia.services.AuthService
import pos.ambrosia.services.PaymentService
import pos.ambrosia.services.RefundService
import pos.ambrosia.services.RolesService
import pos.ambrosia.services.TokenService
import pos.ambrosia.services.WalletAdminNotificationService
import pos.ambrosia.services.WalletRateService
import pos.ambrosia.utils.ExposedTestDb
import pos.ambrosia.utils.FakeLightningBackend
import pos.ambrosia.utils.installWalletAuth
import pos.ambrosia.utils.withWalletAuthCookie
import java.io.File
import kotlin.test.Test
import kotlin.test.assertEquals

private fun Application.installTestWalletRoutes() {
    routing {
        route("/wallet") {
            wallet(
                TokenService(environment),
                AuthService(environment),
                RolesService(environment),
                PaymentService(),
                WalletRateService(),
                RefundService(ActiveLightningBackend),
                WalletAdminNotificationService(),
            )
        }
    }
}

class WalletSeedRouteTest {
    private lateinit var databaseFile: File

    @Before
    fun setUp() {
        databaseFile = ExposedTestDb.connect()
        ActiveLightningBackend.closeActive()
    }

    @After
    fun tearDown() {
        ExposedTestDb.cleanup(databaseFile)
        ActiveLightningBackend.closeActive()
    }

    @Test
    fun `seed returns unauthorized without a wallet session`() =
        testApplication {
            installWalletAuth()
            application {
                install(ContentNegotiation) { json() }
                handler()
                installTestWalletRoutes()
            }

            val seedResponse =
                client.post("/wallet/seed") {
                    contentType(ContentType.Application.Json)
                    setBody("""{"password":"any-password"}""")
                }

            assertEquals(HttpStatusCode.Unauthorized, seedResponse.status)
        }

    @Test
    fun `seed rejects the wrong wallet password without locking out on a single failure`() =
        testApplication {
            val walletAccessToken = installWalletAuth()
            application {
                install(ContentNegotiation) { json() }
                handler()
                installTestWalletRoutes()
            }

            val seedResponse =
                client.post("/wallet/seed") {
                    withWalletAuthCookie(walletAccessToken)
                    contentType(ContentType.Application.Json)
                    setBody("""{"password":"wrong-role-password"}""")
                }

            assertEquals(HttpStatusCode.Unauthorized, seedResponse.status)
        }

    @Test
    fun `seed locks out after six consecutive wrong passwords`() =
        testApplication {
            val walletAccessToken = installWalletAuth()
            application {
                install(ContentNegotiation) { json() }
                handler()
                installTestWalletRoutes()
            }

            repeat(5) {
                client.post("/wallet/seed") {
                    withWalletAuthCookie(walletAccessToken)
                    contentType(ContentType.Application.Json)
                    setBody("""{"password":"wrong-role-password"}""")
                }
            }
            val sixthAttemptResponse =
                client.post("/wallet/seed") {
                    withWalletAuthCookie(walletAccessToken)
                    contentType(ContentType.Application.Json)
                    setBody("""{"password":"wrong-role-password"}""")
                }

            assertEquals(HttpStatusCode.TooManyRequests, sixthAttemptResponse.status)
        }

    @Test
    fun `seed accepts the correct wallet password and returns the active backend's seed`() =
        testApplication {
            val testApplicationConfig =
                MapApplicationConfig(
                    "secret" to "seed-correct-password-test-secret",
                    "jwt.issuer" to "seed-correct-password-test-issuer",
                    "jwt.audience" to "seed-correct-password-test-audience",
                )
            environment { config = testApplicationConfig }

            val roleId = ExposedTestDb.seedRole("seed-correct-password-role", isAdmin = true)
            val userId = ExposedTestDb.seedUser("seed-correct-password-user", roleId)

            application {
                install(ContentNegotiation) { json() }
                configureAuthentication()
                handler()
                installTestWalletRoutes()
            }

            val testEnvironment = applicationEnvironment { config = testApplicationConfig }
            RolesService(testEnvironment).updateWalletPasswordForUser(userId, "correct-role-password".toCharArray())
            val walletAccessToken = TokenService(testEnvironment).generateWalletAccessToken(userId)
            ActiveLightningBackend.set(FakeLightningBackend("test-seed-phrase"))

            val wrongPasswordResponse =
                client.post("/wallet/seed") {
                    withWalletAuthCookie(walletAccessToken)
                    contentType(ContentType.Application.Json)
                    setBody("""{"password":"wrong-role-password"}""")
                }
            val correctPasswordResponse =
                client.post("/wallet/seed") {
                    withWalletAuthCookie(walletAccessToken)
                    contentType(ContentType.Application.Json)
                    setBody("""{"password":"correct-role-password"}""")
                }

            assertEquals(HttpStatusCode.Unauthorized, wrongPasswordResponse.status)
            assertEquals(HttpStatusCode.OK, correctPasswordResponse.status)
            assertEquals("test-seed-phrase", correctPasswordResponse.bodyAsText())
        }

    @Test
    fun `seed shares the same lockout as wallet auth for the same account`() =
        testApplication {
            val testApplicationConfig =
                MapApplicationConfig(
                    "secret" to "seed-shared-lockout-test-secret",
                    "jwt.issuer" to "seed-shared-lockout-test-issuer",
                    "jwt.audience" to "seed-shared-lockout-test-audience",
                )
            environment { config = testApplicationConfig }

            val roleId = ExposedTestDb.seedRole("seed-shared-lockout-role", isAdmin = true)
            val userId = ExposedTestDb.seedUser("seed-shared-lockout-user", roleId)

            application {
                install(ContentNegotiation) { json() }
                configureAuthentication()
                handler()
                installTestWalletRoutes()
            }

            val tokenService = TokenService(applicationEnvironment { config = testApplicationConfig })
            val adminUserInfo =
                AuthResponse(
                    id = userId,
                    name = "seed-shared-lockout-user",
                    roleId = roleId,
                    role = "seed-shared-lockout-role",
                    isAdmin = true,
                )
            val adminCookies =
                "accessToken=${tokenService.generateAccessToken(adminUserInfo)}; " +
                    "refreshToken=${tokenService.generateRefreshToken(adminUserInfo)}"
            val walletAccessToken = tokenService.generateWalletAccessToken(userId)

            repeat(6) {
                client.post("/wallet/auth") {
                    header(HttpHeaders.Cookie, adminCookies)
                    contentType(ContentType.Application.Json)
                    setBody("""{"password":"wrong-role-password"}""")
                }
            }

            val seedResponse =
                client.post("/wallet/seed") {
                    withWalletAuthCookie(walletAccessToken)
                    contentType(ContentType.Application.Json)
                    setBody("""{"password":"wrong-role-password"}""")
                }

            assertEquals(HttpStatusCode.TooManyRequests, seedResponse.status)
        }
}
