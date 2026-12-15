package com.douglas565.scrcpywifi.net

/** Endereços descobertos via NsdManager (preenchido na F2). */
data class WirelessDebugInfo(
    val connectHost: String? = null,
    val connectPort: Int? = null,
    val pairingHost: String? = null,
    val pairingPort: Int? = null,
    val updatedAtEpochMs: Long = 0L,
) {
    fun connectEndpoint(): String? =
        if (connectHost != null && connectPort != null) "$connectHost:$connectPort" else null

    fun pairingEndpoint(): String? =
        if (pairingHost != null && pairingPort != null) "$pairingHost:$pairingPort" else null
}
