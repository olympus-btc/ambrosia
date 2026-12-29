package pos.ambrosia.utils

fun requireValid(
    condition: Boolean,
    lazyMessage: () -> String,
) {
    if (!condition) throw RequestValidationException(lazyMessage())
}

fun requireMaxLength(
    fieldValue: String?,
    maxLength: Int,
    fieldName: String,
) {
    requireValid(fieldValue == null || fieldValue.length <= maxLength) { "$fieldName must be at most $maxLength characters" }
}

fun requireInRange(
    fieldValue: Long?,
    min: Long,
    max: Long,
    fieldName: String,
) {
    requireValid(fieldValue == null || fieldValue in min..max) { "$fieldName must be between $min and $max" }
}
