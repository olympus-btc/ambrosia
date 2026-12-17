package pos.ambrosia.utest

import io.ktor.server.config.MapApplicationConfig
import io.ktor.server.testing.testApplication
import org.flywaydb.core.Flyway
import org.jetbrains.exposed.v1.jdbc.Database
import org.jetbrains.exposed.v1.jdbc.transactions.TransactionManager
import org.jetbrains.exposed.v1.jdbc.transactions.transaction
import org.junit.After
import org.junit.Before
import pos.ambrosia.configureInvoicePayoutSnapshotEncryptionBackfill
import pos.ambrosia.db.tables.InvoiceEntity
import pos.ambrosia.utils.SecretsCipher
import java.io.File
import java.sql.Connection
import java.sql.DriverManager
import java.sql.SQLException
import java.util.UUID
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFailsWith
import kotlin.test.assertTrue

class InvoicePayoutSnapshotMigrationTest {
    private lateinit var databaseFile: File

    private var currencyId = ""
    private val clientId = UUID.randomUUID().toString()
    private val projectId = UUID.randomUUID().toString()
    private val taskId = UUID.randomUUID().toString()
    private val paymentMethodId = UUID.randomUUID().toString()
    private val paymentId = UUID.randomUUID().toString()

    @Before
    fun setUp() {
        databaseFile = File.createTempFile("ambrosia-migration-test", ".db")
        databaseFile.deleteOnExit()
    }

    @After
    fun tearDown() {
        databaseFile.delete()
    }

    @Test
    fun `rejects an encrypted payout snapshot while the json check from V44 is still in place`() {
        migrateUpTo("63")

        openConnection().use { connection ->
            seedClientProjectAndTask(connection)
            val encryptedPayoutSnapshot = encryptedPayoutSnapshot("rejects-before-secret")

            val jsonCheckFailure =
                assertFailsWith<SQLException> {
                    insertInvoice(connection, UUID.randomUUID().toString(), "INV-REJECTED", encryptedPayoutSnapshot)
                }

            assertTrue(jsonCheckFailure.message.orEmpty().contains("CHECK constraint failed"))
        }
    }

    @Test
    fun `accepts an encrypted payout snapshot once the json check is removed`() {
        migrateUpTo("63")
        migrateToLatest()

        openConnection().use { connection ->
            seedClientProjectAndTask(connection)
            val invoiceId = UUID.randomUUID().toString()
            val encryptedPayoutSnapshot = encryptedPayoutSnapshot("accepts-after-secret")

            insertInvoice(connection, invoiceId, "INV-ACCEPTED", encryptedPayoutSnapshot)

            assertEquals(encryptedPayoutSnapshot, readPayoutSnapshot(connection, invoiceId))
        }
    }

    @Test
    fun `keeps existing invoices and every row linked to them after the migration`() {
        migrateUpTo("63")
        val legacyPayoutSnapshot = """{"id":"legacy-account","type":"bank","accountHolder":"Jane Doe"}"""
        val bankInvoiceId = UUID.randomUUID().toString()
        val lightningInvoiceId = UUID.randomUUID().toString()
        val timeEntryId = UUID.randomUUID().toString()
        val lineItemId = UUID.randomUUID().toString()

        openConnection().use { connection ->
            seedClientProjectAndTask(connection)
            insertInvoice(connection, bankInvoiceId, "INV-BANK", legacyPayoutSnapshot)
            insertInvoice(connection, lightningInvoiceId, "INV-LIGHTNING", null, paymentMethod = "lightning")
            insertTimeEntry(connection, timeEntryId, bankInvoiceId)
            insertLineItem(connection, lineItemId, bankInvoiceId)
            insertInvoicePayment(connection, bankInvoiceId)
        }

        migrateToLatest()

        openConnection().use { connection ->
            assertEquals(2, count(connection, "SELECT COUNT(*) FROM invoices"))
            assertEquals(legacyPayoutSnapshot, readPayoutSnapshot(connection, bankInvoiceId))
            assertEquals(null, readPayoutSnapshot(connection, lightningInvoiceId))
            assertEquals(1, countRowsLinkedToInvoice(connection, "time_entries", timeEntryId, bankInvoiceId))
            assertEquals(1, countRowsLinkedToInvoice(connection, "invoice_line_items", lineItemId, bankInvoiceId))
            assertEquals(1, count(connection, "SELECT COUNT(*) FROM invoice_payments WHERE invoice_id = ?", bankInvoiceId))
            assertEquals(0, count(connection, "SELECT COUNT(*) FROM pragma_foreign_key_check"))
            assertEquals("ok", readSingleText(connection, "PRAGMA integrity_check"))
        }
    }

    @Test
    fun `keeps the unique invoice number and the status check after the migration`() {
        migrateUpTo("63")
        migrateToLatest()

        openConnection().use { connection ->
            seedClientProjectAndTask(connection)
            insertInvoice(connection, UUID.randomUUID().toString(), "INV-UNIQUE", null)

            val duplicateNumberFailure =
                assertFailsWith<SQLException> {
                    insertInvoice(connection, UUID.randomUUID().toString(), "INV-UNIQUE", null)
                }
            val invalidStatusFailure =
                assertFailsWith<SQLException> {
                    insertInvoice(connection, UUID.randomUUID().toString(), "INV-BAD-STATUS", null, status = "unknown")
                }

            assertTrue(duplicateNumberFailure.message.orEmpty().contains("UNIQUE constraint failed: invoices.invoice_number"))
            assertTrue(invalidStatusFailure.message.orEmpty().contains("CHECK constraint failed"))
        }
    }

    @Test
    fun `startup backfill encrypts a legacy plaintext payout snapshot on the migrated schema`() {
        migrateUpTo("63")
        val legacyPayoutSnapshot = """{"id":"legacy-account","type":"bank","accountHolder":"Jane Doe"}"""
        val invoiceId = UUID.randomUUID().toString()
        openConnection().use { connection ->
            seedClientProjectAndTask(connection)
            insertInvoice(connection, invoiceId, "INV-BACKFILL", legacyPayoutSnapshot)
        }
        migrateToLatest()
        val migratedDatabase = Database.connect("jdbc:sqlite:${databaseFile.absolutePath}", driver = "org.sqlite.JDBC")

        try {
            testApplication {
                environment {
                    config = MapApplicationConfig("secret" to "migration-backfill-secret")
                }
                application {
                    configureInvoicePayoutSnapshotEncryptionBackfill()
                }
            }

            val fieldEncryptionKey = SecretsCipher.deriveFieldEncryptionKey("migration-backfill-secret")
            val storedPayoutSnapshot = transaction { InvoiceEntity.findById(UUID.fromString(invoiceId))?.payoutSnapshot }
            assertEquals(legacyPayoutSnapshot, SecretsCipher.decryptOrNull(storedPayoutSnapshot, fieldEncryptionKey))
        } finally {
            TransactionManager.closeAndUnregister(migratedDatabase)
        }
    }

    private fun migrateUpTo(targetVersion: String) {
        flywayFor(targetVersion).migrate()
    }

    private fun migrateToLatest() {
        flywayFor(null).migrate()
    }

    private fun flywayFor(targetVersion: String?): Flyway =
        Flyway
            .configure()
            .dataSource("jdbc:sqlite:${databaseFile.absolutePath}", null, null)
            .locations("classpath:db/migration")
            .mixed(true)
            .apply { targetVersion?.let { target(it) } }
            .load()

    private fun openConnection(): Connection =
        DriverManager.getConnection("jdbc:sqlite:${databaseFile.absolutePath}").also { connection ->
            connection.createStatement().use { statement -> statement.execute("PRAGMA foreign_keys = ON") }
        }

    private fun encryptedPayoutSnapshot(secret: String): String =
        SecretsCipher.encrypt(
            """{"id":"account","type":"bank","accountHolder":"Jane Doe"}""",
            SecretsCipher.deriveFieldEncryptionKey(secret),
        )

    private fun seedClientProjectAndTask(connection: Connection) {
        currencyId = readSingleText(connection, "SELECT id FROM currency LIMIT 1")
        execute(
            connection,
            "INSERT INTO clients (id, name, currency_id, hourly_rate_cents, billing_cycle, payment_method) " +
                "VALUES (?, 'Client', ?, 1000, 'monthly', 'bank')",
            clientId,
            currencyId,
        )
        execute(
            connection,
            "INSERT INTO projects (id, client_id, name, status) VALUES (?, ?, 'Project', 'in_progress')",
            projectId,
            clientId,
        )
        execute(connection, "INSERT INTO tasks (id, name) VALUES (?, 'Task')", taskId)
        execute(
            connection,
            "INSERT INTO payment_methods (id, name) VALUES (?, ?)",
            paymentMethodId,
            "migration-test-$paymentMethodId",
        )
        execute(
            connection,
            "INSERT INTO payments (id, method_id, currency_id, transaction_id, amount) VALUES (?, ?, ?, ?, 10.0)",
            paymentId,
            paymentMethodId,
            currencyId,
            UUID.randomUUID().toString(),
        )
    }

    private fun insertInvoice(
        connection: Connection,
        invoiceId: String,
        invoiceNumber: String,
        payoutSnapshot: String?,
        paymentMethod: String = "bank",
        status: String = "pending",
    ) {
        execute(
            connection,
            "INSERT INTO invoices (id, invoice_year, invoice_number, client_id, status, currency_id, period_start, " +
                "period_end, total_cents, payout_snapshot, payment_method) " +
                "VALUES (?, 2026, ?, ?, ?, ?, '2026-01-01', '2026-01-31', 1000, ?, ?)",
            invoiceId,
            invoiceNumber,
            clientId,
            status,
            currencyId,
            payoutSnapshot,
            paymentMethod,
        )
    }

    private fun insertTimeEntry(
        connection: Connection,
        timeEntryId: String,
        invoiceId: String,
    ) {
        execute(
            connection,
            "INSERT INTO time_entries (id, project_id, task_id, entry_date, duration_minutes, invoice_id, is_locked) " +
                "VALUES (?, ?, ?, '2026-01-10', 60, ?, 1)",
            timeEntryId,
            projectId,
            taskId,
            invoiceId,
        )
    }

    private fun insertLineItem(
        connection: Connection,
        lineItemId: String,
        invoiceId: String,
    ) {
        execute(
            connection,
            "INSERT INTO invoice_line_items (id, invoice_id, project_id, task_id, quantity_minutes, rate_cents, amount_cents) " +
                "VALUES (?, ?, ?, ?, 60, 1000, 1000)",
            lineItemId,
            invoiceId,
            projectId,
            taskId,
        )
    }

    private fun insertInvoicePayment(
        connection: Connection,
        invoiceId: String,
    ) {
        execute(connection, "INSERT INTO invoice_payments (payment_id, invoice_id) VALUES (?, ?)", paymentId, invoiceId)
    }

    private fun execute(
        connection: Connection,
        sql: String,
        vararg parameters: String?,
    ) {
        connection.prepareStatement(sql).use { statement ->
            parameters.forEachIndexed { parameterIndex, parameter -> statement.setString(parameterIndex + 1, parameter) }
            statement.executeUpdate()
        }
    }

    private fun readPayoutSnapshot(
        connection: Connection,
        invoiceId: String,
    ): String? =
        connection.prepareStatement("SELECT payout_snapshot FROM invoices WHERE id = ?").use { statement ->
            statement.setString(1, invoiceId)
            statement.executeQuery().use { resultSet ->
                resultSet.next()
                resultSet.getString(1)
            }
        }

    private fun count(
        connection: Connection,
        sql: String,
        vararg parameters: String,
    ): Int =
        connection.prepareStatement(sql).use { statement ->
            parameters.forEachIndexed { parameterIndex, parameter -> statement.setString(parameterIndex + 1, parameter) }
            statement.executeQuery().use { resultSet ->
                resultSet.next()
                resultSet.getInt(1)
            }
        }

    private fun countRowsLinkedToInvoice(
        connection: Connection,
        tableName: String,
        rowId: String,
        invoiceId: String,
    ): Int = count(connection, "SELECT COUNT(*) FROM $tableName WHERE id = ? AND invoice_id = ?", rowId, invoiceId)

    private fun readSingleText(
        connection: Connection,
        sql: String,
    ): String =
        connection.createStatement().use { statement ->
            statement.executeQuery(sql).use { resultSet ->
                resultSet.next()
                resultSet.getString(1)
            }
        }
}
