# Guía de la app

Todo se guarda en tu teléfono (IndexedDB). No hay servidor ni cuentas.

- **Inicio**: saldo total, proyección de fin de mes, presupuestos, salud financiera, pagos fijos próximos y vencimientos.
- **＋ Nuevo / Pegar / Escanear**: cargá gastos a mano, pegá un comprobante (Atajo de iOS) o escaneá una captura.
- **Movimientos**: buscador, filtros (cuenta, categoría, fechas, montos), totales y exportación a CSV.
- **Presupuestos**: topes por categoría con sugerencias según tu historial.
- **Gastos fijos**: suscripciones y pagos periódicos detectados solos, con aviso de aumentos.
- **Informes** y **Salud financiera**: reparto por categoría, comparación entre meses, patrimonio y puntaje.
- **Cuentas en USD**: cotización manual o desde internet; los totales se muestran en pesos.
- **Seguridad** (Ajustes): PIN de 4 a 8 dígitos con auto-bloqueo y copia de seguridad cifrada con contraseña.
  Guardá la contraseña: sin ella la copia cifrada no se puede recuperar.
- **Accesos directos**: al instalar la app, mantené apretado el ícono para ir directo a Nuevo gasto, Pegar, Escanear o Presupuestos.

Pruebas: `node --test tests/*.test.mjs` y, con `node serve.mjs 8080` corriendo, `node tests/e2eN.mjs`.
