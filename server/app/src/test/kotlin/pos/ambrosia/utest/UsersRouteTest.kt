package pos.ambrosia.utest

import io.ktor.client.request.get
import io.ktor.client.request.header
import io.ktor.client.request.put
import io.ktor.client.request.setBody
import io.ktor.client.statement.HttpResponse
import io.ktor.client.statement.bodyAsText
import io.ktor.http.HttpHeaders
import io.ktor.http.HttpStatusCode
import io.ktor.serialization.kotlinx.json.json
import io.ktor.server.application.install
import io.ktor.server.plugins.contentnegotiation.ContentNegotiation
import io.ktor.server.testing.ApplicationTestBuilder
import io.ktor.server.testing.testApplication
import kotlinx.serialization.json.Json
import org.junit.After
import org.junit.Before
import pos.ambrosia.api.configureUsers
import pos.ambrosia.api.handler
import pos.ambrosia.models.UserMeResponse
import pos.ambrosia.services.UsersService
import pos.ambrosia.utils.ADMIN_AUTH_TEST_SECRET
import pos.ambrosia.utils.AuthCookies
import pos.ambrosia.utils.ExposedTestDb
import pos.ambrosia.utils.TEST_USER_PIN
import pos.ambrosia.utils.grantPermission
import pos.ambrosia.utils.installAdminAuth
import pos.ambrosia.utils.testEnvironmentWithSecret
import pos.ambrosia.utils.withAuthCookies
import java.io.File
import java.util.UUID
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertTrue

class UsersRouteTest {
    private lateinit var databaseFile: File

    private val testEnvironment = testEnvironmentWithSecret(ADMIN_AUTH_TEST_SECRET)
    private val usersService = UsersService(testEnvironment)

    @Before
    fun setUp() {
        databaseFile = ExposedTestDb.connect()
    }

    @After
    fun tearDown() {
        ExposedTestDb.cleanup(databaseFile)
    }

    @Test
    fun `update user responds with a validation error when the role does not exist`() =
        testApplication {
            val auth = installUsersRoutes()
            val userId = seedCashier()
            val unknownRoleId = UUID.randomUUID().toString()

            val unknownRoleResponse = updateUser(auth, userId, """"roleId":"$unknownRoleId"""")

            assertEquals(HttpStatusCode.BadRequest, unknownRoleResponse.status)
            assertEquals("""{"message":"Role does not exist: $unknownRoleId"}""", unknownRoleResponse.bodyAsText())
        }

    @Test
    fun `update user keeps the stored name and pin when the role does not exist`() =
        testApplication {
            val auth = installUsersRoutes()
            val userId = seedCashier()
            val originalStoredPin = ExposedTestDb.readStoredPin(userId)

            updateUser(auth, userId, """"name":"renamed-user","pin":"654321","roleId":"${UUID.randomUUID()}"""")

            assertEquals("cashier-user", usersService.getUserById(userId)?.name)
            assertEquals(originalStoredPin, ExposedTestDb.readStoredPin(userId))
        }

    @Test
    fun `update user responds not found for a deleted user`() =
        testApplication {
            val auth = installUsersRoutes()
            val userId = seedCashier()
            assertTrue(usersService.deleteUser(userId))

            val deletedUserResponse = updateUser(auth, userId, """"name":"renamed-user"""")

            assertEquals(HttpStatusCode.NotFound, deletedUserResponse.status)
        }

    @Test
    fun `current user endpoint returns the role id instead of the role name`() =
        testApplication {
            val auth = installUsersRoutes()
            val adminRoleId = ExposedTestDb.seedRole("admin-test-role")

            val currentUserResponse = client.get("/users/me") { withAuthCookies(auth) }

            assertEquals(HttpStatusCode.OK, currentUserResponse.status)
            val currentUser = Json.decodeFromString<UserMeResponse>(currentUserResponse.bodyAsText()).user
            assertEquals("admin-test-role", currentUser.role)
            assertEquals(adminRoleId, currentUser.roleId)
        }

    private fun ApplicationTestBuilder.installUsersRoutes(): AuthCookies {
        val auth = installAdminAuth()
        grantPermission("admin-test-role", "users_update")
        application {
            install(ContentNegotiation) { json() }
            handler()
            configureUsers()
        }
        return auth
    }

    private fun seedCashier(): String =
        ExposedTestDb.seedUserWithPin("cashier-user", "123456", testEnvironment, ExposedTestDb.seedRole("Cashier"))

    private suspend fun ApplicationTestBuilder.updateUser(
        auth: AuthCookies,
        userId: String,
        updatedFields: String,
    ): HttpResponse =
        client.put("/users/$userId") {
            withAuthCookies(auth)
            header(HttpHeaders.ContentType, "application/json")
            setBody("""{$updatedFields,"currentUserPin":"$TEST_USER_PIN"}""")
        }
}
