package pos.ambrosia.utest

import pos.ambrosia.models.TicketDateFormat
import pos.ambrosia.utils.LightningInvoiceDescription
import pos.ambrosia.utils.LightningInvoiceDescriptionData
import java.time.LocalDate
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFalse
import kotlin.test.assertTrue

class LightningInvoiceDescriptionTest {
    private val descriptionData =
        LightningInvoiceDescriptionData(
            businessName = "Alice Studio",
            clientName = "Acme",
            invoiceNumber = "2026-000012",
            periodStart = LocalDate.of(2026, 12, 7),
            periodEnd = LocalDate.of(2026, 12, 11),
            totalCents = 150_050,
            currencyAcronym = "USD",
        )

    private fun render(
        template: String,
        dateFormat: TicketDateFormat = TicketDateFormat.DAY_MONTH_YEAR,
        data: LightningInvoiceDescriptionData = descriptionData,
    ): String = LightningInvoiceDescription.render(template, dateFormat, data)

    @Test
    fun `renders the default template`() {
        assertEquals(
            "Alice Studio 2026-000012 (07/12/2026 - 11/12/2026)",
            render(LightningInvoiceDescription.DEFAULT_TEMPLATE),
        )
    }

    @Test
    fun `renders the client name and total`() {
        assertEquals("Acme: 1500.50 USD", render("{{client.name}}: {{invoice.total}}"))
    }

    @Test
    fun `renders the period with the selected date format`() {
        val periodTemplate = "{{invoice.periodStart}} {{invoice.periodEnd}}"

        assertEquals("12/07/2026 12/11/2026", render(periodTemplate, TicketDateFormat.MONTH_DAY_YEAR))
        assertEquals("2026-12-07 2026-12-11", render(periodTemplate, TicketDateFormat.YEAR_MONTH_DAY))
    }

    @Test
    fun `does not expand variables contained in the replaced values`() {
        val clientNamedAsVariable = descriptionData.copy(clientName = "{{invoice.total}} \$1")

        assertEquals("{{invoice.total}} \$1", render("{{client.name}}", data = clientNamedAsVariable))
    }

    @Test
    fun `keeps unknown variables as literal text`() {
        assertEquals("{{invoice.unknown}} Acme", render("{{invoice.unknown}} {{client.name}}"))
    }

    @Test
    fun `collapses the whitespace left by empty values`() {
        val withoutBusinessName = descriptionData.copy(businessName = "")

        assertEquals("Invoice Acme", render("Invoice {{config.businessName}}\n{{client.name}} ", data = withoutBusinessName))
    }

    @Test
    fun `falls back to the default template when the result is empty`() {
        val withoutBusinessName = descriptionData.copy(businessName = "")

        assertEquals(
            "2026-000012 (07/12/2026 - 11/12/2026)",
            render("{{config.businessName}}", data = withoutBusinessName),
        )
    }

    @Test
    fun `keeps a description with exactly the maximum length`() {
        val longestDescription = "a".repeat(LightningInvoiceDescription.MAX_DESCRIPTION_LENGTH)

        assertEquals(longestDescription, render(longestDescription))
    }

    @Test
    fun `truncates a description over the maximum length`() {
        val truncatedDescription = render("a".repeat(LightningInvoiceDescription.MAX_DESCRIPTION_LENGTH + 1))

        assertEquals(LightningInvoiceDescription.MAX_DESCRIPTION_LENGTH, truncatedDescription.length)
        assertTrue(truncatedDescription.endsWith("…"))
    }

    @Test
    fun `does not split an emoji when truncating`() {
        val truncatedDescription = render("a".repeat(126) + "😀😀")

        assertEquals("a".repeat(126) + "…", truncatedDescription)
        assertFalse(truncatedDescription.any { character -> character.isSurrogate() })
    }
}
