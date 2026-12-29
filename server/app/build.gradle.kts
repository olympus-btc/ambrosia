import kotlinx.kover.gradle.plugin.dsl.CoverageUnit

version = "0.11.0-beta"

plugins {
    alias(libs.plugins.kotlin.jvm)
    alias(libs.plugins.ktor)
    alias(libs.plugins.kotlin.plugin.serialization)
    alias(libs.plugins.ktlint)
    alias(libs.plugins.kover)
    application
}

repositories {
    mavenCentral()
}

dependencies {
    implementation(libs.ktor.server.core)
    implementation(libs.ktor.server.netty)
    implementation(libs.ktor.server.content.negotiation)
    implementation(libs.ktor.server.cors)
    implementation(libs.ktor.server.auth)
    implementation(libs.ktor.server.auth.jwt)
    implementation(libs.ktor.server.status.pages)
    implementation(libs.ktor.server.websockets)
    implementation(libs.ktor.server.rate.limit)
    implementation(libs.ktor.server.body.limit)
    implementation(libs.ktor.server.default.headers)
    implementation(libs.ktor.network.tls.certificates)

    implementation(libs.ktor.client.core)
    implementation(libs.ktor.client.cio)
    implementation(libs.ktor.client.auth)
    implementation(libs.ktor.client.content.negotiation)
    implementation(libs.ktor.client.websockets)
    implementation(libs.ktor.serialization.kotlinx.json)

    implementation(libs.logback.classic)

    implementation(libs.exposed.core)
    implementation(libs.exposed.dao)
    implementation(libs.exposed.jdbc)
    implementation(libs.flyway.core)
    implementation(libs.sqlite.jdbc)
    implementation(libs.hikaricp)

    implementation(libs.clikt)
    implementation(libs.lightning.kmp)
    implementation(libs.bitcoin.kmp)
    implementation(libs.nostrino)
    implementation(libs.okio)

    implementation(libs.escpos.coffee)
    implementation(libs.zxing.core)
    implementation(libs.web.push.java) {
        exclude(group = "org.bouncycastle", module = "bcprov-jdk15on")
        exclude(group = "org.apache.httpcomponents", module = "httpasyncclient")
    }
    implementation(libs.bouncycastle.provider)
    implementation(libs.jose4j)
    implementation(libs.async.http.client)

    testImplementation(libs.kotlin.test)
    testImplementation(libs.kotlin.test.junit)
    testImplementation(libs.mockito.kotlin)
    testImplementation(libs.mockito.core)
    testImplementation(libs.ktor.client.mock)
    testImplementation(libs.ktor.server.test.host)
}

configurations.runtimeClasspath {
    resolutionStrategy.activateDependencyLocking()
    resolutionStrategy.force(
        "com.fasterxml.jackson.core:jackson-core:2.22.3",
        "com.fasterxml.jackson.core:jackson-databind:2.22.3",
        "com.google.guava:guava:33.7.2-jre",
    )
}

tasks.test {
    testLogging {
        events("passed", "skipped", "failed")
    }
}

tasks.named<Jar>("jar") {
    manifest {
        attributes["Main-Class"] = "pos.ambrosia.AmbrosiaKt"
        attributes("Implementation-Version" to project.version)
    }

    exclude("META-INF/*.DSA", "META-INF/*.RSA", "META-INF/*.SF")
    from(configurations.runtimeClasspath.get().map { if (it.isDirectory) it else zipTree(it) })

    from("src/main/resources") {
        include("**/*")
    }

    duplicatesStrategy = DuplicatesStrategy.EXCLUDE

    archiveFileName.set("ambrosia-$version.jar")
}

java {
    toolchain {
        languageVersion = JavaLanguageVersion.of(21)
    }
}

application {
    mainClass = "pos.ambrosia.AmbrosiaKt"
}

ktlint {
    version.set("1.8.0")
}

// Coverage ratchet. Bounds sit just below the measured baseline
// (62.5% line / 26.9% branch) so a regression fails `koverVerify`
// without normal churn tripping it. Raise them as coverage improves.
kover {
    reports {
        verify {
            rule {
                bound {
                    minValue = 58
                    coverageUnits = CoverageUnit.LINE
                }
            }
            rule {
                bound {
                    minValue = 23
                    coverageUnits = CoverageUnit.BRANCH
                }
            }
        }
    }
}
