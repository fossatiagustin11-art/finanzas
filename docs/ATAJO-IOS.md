# Atajo de iOS: gasto rápido (efectivo y cualquier cuenta)

Formato que entiende la app (una línea por movimiento):

    FIN|gasto|1500,50|Kiosco|Efectivo|2026-12-10 14:30
    FIN|ingreso|5000|Changa|Efectivo|2026-12-10 18:00

Campos: tipo (gasto/ingreso) | monto | descripción | cuenta (nombre igual al de la app) | fecha y hora (opcional).

Dos formas de entregarlo a la app (la app instalada no comparte datos con Safari, por eso no se usa un enlace):
1. **Portapapeles**: el Atajo copia la línea; en la app, "📋 Pegar" → "Leer del portapapeles".
2. **Archivo cola**: el Atajo agrega la línea a un archivo de texto en Archivos; cada tanto, en la app, "📷 Escanear / CSV" y elegís ese archivo (los ya cargados se ignoran).
