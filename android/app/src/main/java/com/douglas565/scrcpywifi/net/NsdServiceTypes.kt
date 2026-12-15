package com.douglas565.scrcpywifi.net

enum class NsdKind { CONNECT, PAIRING, OTHER }

/** Tipos mDNS do ADB sem fio (SPEC §5.4). */
object NsdServiceTypes {
    const val CONNECT_TYPE = "_adb-tls-connect._tcp"
    const val PAIRING_TYPE = "_adb-tls-pairing._tcp"

    @JvmStatic
    fun classify(serviceType: String?): NsdKind {
        val normalized = serviceType?.trim()?.trimEnd('.') ?: return NsdKind.OTHER
        return when (normalized) {
            CONNECT_TYPE -> NsdKind.CONNECT
            PAIRING_TYPE -> NsdKind.PAIRING
            else -> NsdKind.OTHER
        }
    }

    @JvmStatic
    fun typeFor(kind: NsdKind): String? = when (kind) {
        NsdKind.CONNECT -> CONNECT_TYPE
        NsdKind.PAIRING -> PAIRING_TYPE
        NsdKind.OTHER -> null
    }
}
