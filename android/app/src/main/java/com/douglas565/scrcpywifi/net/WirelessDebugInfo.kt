package com.douglas565.scrcpywifi.net

/** Endereços descobertos via NsdManager (connect e pairing), com o nome do serviço mDNS. */
data class WirelessDebugInfo(
    val connectHost: String? = null,
    val connectPort: Int? = null,
    val connectName: String? = null,
    val pairingHost: String? = null,
    val pairingPort: Int? = null,
    val pairingName: String? = null,
    val updatedAtEpochMs: Long = 0L,
) {
    fun connectEndpoint(): String? =
        if (connectHost != null && connectPort != null) "$connectHost:$connectPort" else null

    fun pairingEndpoint(): String? =
        if (pairingHost != null && pairingPort != null) "$pairingHost:$pairingPort" else null

    fun withConnect(name: String?, host: String, port: Int, nowMs: Long): WirelessDebugInfo =
        copy(connectHost = host, connectPort = port, connectName = name, updatedAtEpochMs = nowMs)

    fun withPairing(name: String?, host: String, port: Int, nowMs: Long): WirelessDebugInfo =
        copy(pairingHost = host, pairingPort = port, pairingName = name, updatedAtEpochMs = nowMs)

    fun withoutConnectIf(name: String?, nowMs: Long): WirelessDebugInfo =
        if (name != null && name == connectName) {
            copy(connectHost = null, connectPort = null, connectName = null, updatedAtEpochMs = nowMs)
        } else {
            this
        }

    fun withoutPairingIf(name: String?, nowMs: Long): WirelessDebugInfo =
        if (name != null && name == pairingName) {
            copy(pairingHost = null, pairingPort = null, pairingName = null, updatedAtEpochMs = nowMs)
        } else {
            this
        }

    companion object {
        /** Combina fontes (activity/serviço) preferindo a entrada mais recente para cada tipo. */
        @JvmStatic
        fun merge(entries: Collection<WirelessDebugInfo>): WirelessDebugInfo {
            if (entries.isEmpty()) return WirelessDebugInfo()
            val ordered = entries.sortedByDescending { it.updatedAtEpochMs }
            val connect = ordered.firstOrNull { it.connectEndpoint() != null }
            val pairing = ordered.firstOrNull { it.pairingEndpoint() != null }
            val updated = entries.maxOf { it.updatedAtEpochMs }
            return WirelessDebugInfo(
                connectHost = connect?.connectHost,
                connectPort = connect?.connectPort,
                connectName = connect?.connectName,
                pairingHost = pairing?.pairingHost,
                pairingPort = pairing?.pairingPort,
                pairingName = pairing?.pairingName,
                updatedAtEpochMs = updated,
            )
        }
    }
}
