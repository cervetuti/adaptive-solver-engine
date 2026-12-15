# FASE 4.1.4 — Recuperación controlada de Worker pool (reconstruida)

El pool conserva el límite de 3 reinicios en 10 segundos. Después de agotarse, el slot entra en `exhausted`, informa la causa y programa **un intento de recuperación por enfriamiento** (`recoveryProbeMs`, 10.000 ms predeterminado). Si vuelve a fallar, reinicia el enfriamiento sin bucle inmediato. `close()` es terminal y limpia temporizadores.

La inicialización fallida del gestor no queda cacheada indefinidamente. `maxQueueMs: 0` permite despacho inmediato pero rechaza si no hay capacidad lista. Se incluyen 11 tests nuevos. El error de deserialización del runner de Windows no se atribuye a este componente sin evidencia.
