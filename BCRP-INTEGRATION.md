# MCP AI Database con API del BCRP

## Herramientas BCRP Agregadas

| Herramienta | Descripción |
|-------------|-------------|
| `bcrp_get_series` | Consultar cualquier serie del BCRP |
| `bcrp_tipo_cambio` | Tipo de cambio SOL/USD |
| `bcrp_inflacion` | Inflación (IPC) |
| `bcrp_pbi` | Producto Bruto Interno |
| `bcrp_tasas_interes` | Tasas de interés |
| `bcrp_reservas` | Reservas internacionales |
| `bcrp_buscar_series` | Buscar series disponibles |
| `bcrp_series_disponibles` | Listar series predefinidas |

## Ejemplos de Uso

### Tipo de Cambio Actual
```
bcrp_tipo_cambio
```

### Inflación de los últimos 12 meses
```
bcrp_inflacion: startDate=2025-1, endDate=2025-12
```

### PIB Trimestral
```
bcrp_pbi: startDate=2024-1, endDate=2025-4
```

### Consulta Personalizada
```
bcrp_get_series: codes=PD04635XD-PN01270PM, startDate=2024-1, endDate=2025-6
```

## Series Predefinidas

| Código | Nombre |
|--------|--------|
| PD04635XD | Tipo de Cambio Promedio |
| PD04645XD | Tipo de Cambio Venta |
| PN01270PM | IPC Anual |
| PN02521PA | PIB Trimestral |
| PD05462PM | Tasa Corto Plazo |
| PD04662PM | Reservas Internacionales |

## Códigos Adicionales

Visita: https://estadisticas.bcrp.gob.pe/estadisticas/series/

## Configuración

Agregar a `.mcp.json`:

```json
{
  "mcpServers": {
    "mcp-ai-database": {
      "type": "stdio",
      "command": "node",
      "args": ["dist/index.js"]
    }
  }
}
```

## Notas

- La API del BCRP es pública y no requiere autenticación
- Los datos se almacenan automáticamente en la base de datos local
- Las consultas se cachean para mejorar el rendimiento
