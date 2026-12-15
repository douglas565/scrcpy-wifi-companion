package com.douglas565.scrcpywifi.core

import java.util.concurrent.CopyOnWriteArraySet

/** Sinais do serviço para a Activity (toasts de falha/consentimento), em processo. */
enum class CompanionSignal { PERMISSION_DENIED, WRITE_FAILED, CONSENT_REQUIRED }

object CompanionSignals {
    private val listeners = CopyOnWriteArraySet<(CompanionSignal) -> Unit>()

    @JvmStatic
    fun addListener(listener: (CompanionSignal) -> Unit) {
        listeners.add(listener)
    }

    @JvmStatic
    fun removeListener(listener: (CompanionSignal) -> Unit) {
        listeners.remove(listener)
    }

    @JvmStatic
    fun emit(signal: CompanionSignal) {
        for (listener in listeners) runCatching { listener(signal) }
    }

    @JvmStatic
    fun clearForTest() {
        listeners.clear()
    }
}
