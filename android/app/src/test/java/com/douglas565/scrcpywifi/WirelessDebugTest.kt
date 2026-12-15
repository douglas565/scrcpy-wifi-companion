package com.douglas565.scrcpywifi

import com.douglas565.scrcpywifi.core.CompanionSignal
import com.douglas565.scrcpywifi.core.CompanionSignals
import com.douglas565.scrcpywifi.net.NsdKind
import com.douglas565.scrcpywifi.net.NsdServiceTypes
import com.douglas565.scrcpywifi.net.WirelessDebugInfo
import com.douglas565.scrcpywifi.net.WirelessDebugStore
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class WirelessDebugTest {

    @After
    fun cleanup() {
        WirelessDebugStore.resetForTest()
        CompanionSignals.clearForTest()
    }

    @Test
    fun classificaTiposMdns() {
        assertEquals(NsdKind.CONNECT, NsdServiceTypes.classify("_adb-tls-connect._tcp"))
        assertEquals(NsdKind.PAIRING, NsdServiceTypes.classify("_adb-tls-pairing._tcp"))
        assertEquals(NsdKind.CONNECT, NsdServiceTypes.classify(" _adb-tls-connect._tcp. "))
        assertEquals(NsdKind.OTHER, NsdServiceTypes.classify("_adb._tcp"))
        assertEquals(NsdKind.OTHER, NsdServiceTypes.classify(null))
        assertEquals(NsdServiceTypes.CONNECT_TYPE, NsdServiceTypes.typeFor(NsdKind.CONNECT))
        assertEquals(NsdServiceTypes.PAIRING_TYPE, NsdServiceTypes.typeFor(NsdKind.PAIRING))
        assertNull(NsdServiceTypes.typeFor(NsdKind.OTHER))
    }

    @Test
    fun endpointsEManipulacaoDoInfo() {
        var info = WirelessDebugInfo()
        assertNull(info.connectEndpoint())
        assertNull(info.pairingEndpoint())
        info = info.withConnect("adb-1-abc", "192.168.0.23", 41023, 100L)
        assertEquals("192.168.0.23:41023", info.connectEndpoint())
        assertNull(info.pairingEndpoint())
        info = info.withPairing("adb-1-pair", "192.168.0.23", 37215, 200L)
        assertEquals("192.168.0.23:37215", info.pairingEndpoint())

        // nome diferente não limpa
        assertEquals(info.connectEndpoint(), info.withoutConnectIf("outro", 300L).connectEndpoint())
        // nome igual limpa só o connect
        val cleared = info.withoutConnectIf("adb-1-abc", 300L)
        assertNull(cleared.connectEndpoint())
        assertEquals("192.168.0.23:37215", cleared.pairingEndpoint())
        // nome null não limpa
        assertEquals(cleared.pairingEndpoint(), cleared.withoutPairingIf(null, 400L).pairingEndpoint())
        assertNull(info.withoutPairingIf("adb-1-pair", 400L).pairingEndpoint())
    }

    @Test
    fun mergePrefereEntradaMaisRecentePorTipo() {
        val older = WirelessDebugInfo(
            connectHost = "10.0.0.1", connectPort = 1111,
            pairingHost = "10.0.0.1", pairingPort = 2222,
            updatedAtEpochMs = 100L,
        )
        val newer = WirelessDebugInfo(
            connectHost = "10.0.0.9", connectPort = 3333,
            updatedAtEpochMs = 200L,
        )
        val merged = WirelessDebugInfo.merge(listOf(older, newer))
        assertEquals("10.0.0.9:3333", merged.connectEndpoint())
        assertEquals("10.0.0.1:2222", merged.pairingEndpoint())
        assertEquals(200L, merged.updatedAtEpochMs)

        val empty = WirelessDebugInfo.merge(emptyList())
        assertNull(empty.connectEndpoint())
    }

    @Test
    fun storeMesclaFontesENotificaListeners() {
        val seen = mutableListOf<WirelessDebugInfo>()
        val listener: (WirelessDebugInfo) -> Unit = { seen.add(it) }
        WirelessDebugStore.addListener(listener)

        WirelessDebugStore.update(
            "service",
            WirelessDebugInfo(
                connectHost = "192.168.0.23", connectPort = 41023,
                updatedAtEpochMs = 100L,
            ),
        )
        assertEquals("192.168.0.23:41023", WirelessDebugStore.current.connectEndpoint())

        WirelessDebugStore.update(
            "activity",
            WirelessDebugInfo(
                pairingHost = "192.168.0.23", pairingPort = 37215,
                updatedAtEpochMs = 200L,
            ),
        )
        assertEquals("192.168.0.23:41023", WirelessDebugStore.current.connectEndpoint())
        assertEquals("192.168.0.23:37215", WirelessDebugStore.current.pairingEndpoint())

        // remover a fonte do serviço preserva o pairing da activity
        WirelessDebugStore.remove("service")
        assertNull(WirelessDebugStore.current.connectEndpoint())
        assertEquals("192.168.0.23:37215", WirelessDebugStore.current.pairingEndpoint())

        WirelessDebugStore.remove("activity")
        assertNull(WirelessDebugStore.current.pairingEndpoint())
        assertTrue(seen.size >= 4)
        WirelessDebugStore.removeListener(listener)
    }

    @Test
    fun signalsEntregamERemovemListener() {
        val seen = mutableListOf<CompanionSignal>()
        val listener: (CompanionSignal) -> Unit = { seen.add(it) }
        CompanionSignals.addListener(listener)
        CompanionSignals.emit(CompanionSignal.CONSENT_REQUIRED)
        CompanionSignals.emit(CompanionSignal.PERMISSION_DENIED)
        assertEquals(
            listOf(CompanionSignal.CONSENT_REQUIRED, CompanionSignal.PERMISSION_DENIED),
            seen,
        )
        CompanionSignals.removeListener(listener)
        CompanionSignals.emit(CompanionSignal.WRITE_FAILED)
        assertEquals(2, seen.size)
    }
}
