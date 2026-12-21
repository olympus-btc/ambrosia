package pos.ambrosia.utils

import pos.ambrosia.models.TicketDateFormat
import java.math.BigDecimal
import java.time.LocalDate
import java.time.format.DateTimeFormatter
import java.util.Locale

data class LightningInvoiceDescriptionData(
    val businessName: String,
    val clientName: String,
    val invoiceNumber: String,
    val periodStart: LocalDate,
    val periodEnd: LocalDate,
    val totalCents: Int,
    val currencyAcronym: String,
)

object LightningInvoiceDescription {
    const val DEFAULT_TEMPLATE =
        "{{config.businessName}} {{invoice.number}} ({{invoice.periodStart}} - {{invoice.periodEnd}})"
    const val MAX_TEMPLATE_LENGTH = 500
    const val MAX_DESCRIPTION_LENGTH = 128
    private const val ELLIPSIS = "…"
    private val variablePattern = Regex("\\{\\{[A-Za-z.]+\\}\\}")
    private val whitespacePattern = Regex("\\s+")

    fun render(
        template: String,
        dateFormat: TicketDateFormat,
        descriptionData: LightningInvoiceDescriptionData,
    ): String {
        val variableValues = buildVariableValues(dateFormat, descriptionData)
        val resolvedDescription =
            resolveVariables(template, variableValues)
                .ifEmpty { resolveVariables(DEFAULT_TEMPLATE, variableValues) }
        return truncateDescription(resolvedDescription)
    }

    private fun buildVariableValues(
        dateFormat: TicketDateFormat,
        descriptionData: LightningInvoiceDescriptionData,
    ): Map<String, String> {
        val dateFormatter = DateTimeFormatter.ofPattern(dateFormat.pattern, Locale.US)
        val totalAmount = BigDecimal.valueOf(descriptionData.totalCents.toLong(), 2).toPlainString()
        return mapOf(
            "{{config.businessName}}" to descriptionData.businessName,
            "{{client.name}}" to descriptionData.clientName,
            "{{invoice.number}}" to descriptionData.invoiceNumber,
            "{{invoice.periodStart}}" to descriptionData.periodStart.format(dateFormatter),
            "{{invoice.periodEnd}}" to descriptionData.periodEnd.format(dateFormatter),
            "{{invoice.total}}" to "$totalAmount ${descriptionData.currencyAcronym}",
        )
    }

    private fun resolveVariables(
        template: String,
        variableValues: Map<String, String>,
    ): String =
        variablePattern
            .replace(template) { variableMatch -> variableValues[variableMatch.value] ?: variableMatch.value }
            .replace(whitespacePattern, " ")
            .trim()

    private fun truncateDescription(description: String): String {
        if (description.length <= MAX_DESCRIPTION_LENGTH) return description
        val truncatedDescription = description.take(MAX_DESCRIPTION_LENGTH - ELLIPSIS.length)
        val completeDescription =
            if (truncatedDescription.last().isHighSurrogate()) truncatedDescription.dropLast(1) else truncatedDescription
        return completeDescription.trimEnd() + ELLIPSIS
    }
}
