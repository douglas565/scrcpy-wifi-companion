package com.douglas565.scrcpywifi.net

import java.util.concurrent.CopyOnWriteArraySet

/**
 * Estado compartilhado em processo entre Activity e CompanionService.
 * Cada descoberta NsdManager publica sob um sourceId; o store mescla as fontes.
 * Sem dependências Android (testável na JVM).
 */
object WirelessDebugStore {
    private val lock = Any()
    private val sources = LinkedHashMap<String, WirelessDebugInfo>()
    private val listeners = CopyOnWriteArraySet<(WirelessDebugInfo) -> Unit>()

    @Volatile
    var current: WirelessDebugInfo = WirelessDebugInfo()
        private set

    fun update(sourceId: String, info: WirelessDebugInfo) {
        val merged: WirelessDebugInfo
        synchronized(lock) {
            sources[sourceId] = info
            merged = WirelessDebugInfo.merge(sources.values)
            current = merged
        }
        notifyListeners(merged)
    }

    fun remove(sourceId: String) {
        val merged: WirelessDebugInfo
        synchronized(lock) {
            sources.remove(sourceId)
            merged = WirelessDebugInfo.merge(sources.values)
            current = merged
        }
        notifyListeners(merged)
    }

    fun addListener(listener: (WirelessDebugInfo) -> Unit) {
        listeners.add(listener)
        runCatching { listener(current) }
    }

    fun removeListener(listener: (WirelessDebugInfo) -> Unit) {
        listeners.remove(listener)
    }

    private fun notifyListeners(info: WirelessDebugInfo) {
        for (listener in listeners) runCatching { listener(info) }
    }

    fun resetForTest() {
        synchronized(lock) {
            sources.clear()
            current = WirelessDebugInfo()
        }
        listeners.clear()
    }
}
