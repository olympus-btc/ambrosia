package pos.ambrosia.utest

import fr.acinq.bitcoin.MnemonicCode
import pos.ambrosia.config.SeedGenerator
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertNotEquals
import kotlin.test.assertTrue

class SeedGeneratorTest {
    @Test
    fun `generateSeed returns a 24 word mnemonic`() {
        val mnemonicWords = SeedGenerator.generateSeed().split(" ")

        assertEquals(24, mnemonicWords.size)
    }

    @Test
    fun `generateSeed only uses words from the BIP-39 english wordlist`() {
        val bip39EnglishWords = MnemonicCode.englishWordlist.toSet()

        val mnemonicWords = SeedGenerator.generateSeed().split(" ")

        assertTrue(mnemonicWords.all { it in bip39EnglishWords })
    }

    @Test
    fun `generateSeed returns a mnemonic with a valid BIP-39 checksum`() {
        val generatedMnemonic = SeedGenerator.generateSeed()

        MnemonicCode.validate(generatedMnemonic)
    }

    @Test
    fun `generateSeed returns a different mnemonic on each call`() {
        val firstMnemonic = SeedGenerator.generateSeed()
        val secondMnemonic = SeedGenerator.generateSeed()

        assertNotEquals(firstMnemonic, secondMnemonic)
    }

    @Test
    fun `generateSecureSeed returns the sha256 hex of the input`() {
        val hashedSeed = SeedGenerator.generateSecureSeed("abc")

        assertEquals("ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad", hashedSeed)
    }
}
