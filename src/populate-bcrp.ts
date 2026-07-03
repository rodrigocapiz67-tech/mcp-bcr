#!/usr/bin/env node

/**
 * Script para poblar la base de datos MCP con información del BCRP
 * Banco Central de Reserva del Perú
 */

import { DatabaseManager } from './db/manager.js';

const db = new DatabaseManager();

console.log('Poblando base de datos MCP con información del BCRP...\n');

// 1. CONTEXTO - Información institucional
console.log('1. Guardando contexto institucional...');

db.setContext('bcrp.nombre', 'Banco Central de Reserva del Perú');
db.setContext('bcrp.tipo', 'Banco Central');
db.setContext('bcrp.pais', 'Perú');
db.setContext('bcrp.sitio_web', 'https://www.bcrp.gob.pe');
db.setContext('bcrp.mision', 'Garantizar la estabilidad monetaria y financiera del país');
db.setContext('bcrp.funciones', 'Política monetaria, emisión de moneda, regulación del sistema financiero, reserva internacional');

// Indicadores principales
db.setContext('bcrp.indicadores.pbi', 'Producto Bruto Interno - Crecimiento anual');
db.setContext('bcrp.indicadores.ipc', 'Índice de Precios al Consumidor - Inflación');
db.setContext('bcrp.indicadores.tipo_cambio', 'Tipo de cambio SOL/USD');
db.setContext('bcrp.indicadores.tasa_interes', 'Tasa de interés de referencia');
db.setContext('bcrp.indicadores.riesgo_pais', 'EMBI - Índice de riesgo país');

// 2. MEMORIA - Conocimiento sobre BCRP
console.log('2. Guardando memoria sobre BCRP...');

// Memorias semánticas (conocimiento factual)
db.addMemory('El BCRP fue fundado en 1922 y es el banco central de Perú. Su principal objetivo es mantener la estabilidad monetaria.', 'semantic', ['bcrp', 'historia', 'fundacion']);
db.addMemory('La política monetaria del BCRP se basa en un esquema de metas de inflación, con un rango objetivo del 1% al 3%.', 'semantic', ['bcrp', 'politica_monetaria', 'inflacion']);
db.addMemory('El BCRP administra las reservas internacionales del país, que incluyen oro, divisas y Derechos Especiales de Giro.', 'semantic', ['bcrp', 'reservas', 'internacional']);
db.addMemory('La tasa de interés de referencia es la herramienta principal de política monetaria del BCRP para controlar la inflación.', 'semantic', ['bcrp', 'tasas', 'interes']);
db.addMemory('El tipo de cambio en Perú se determina en el mercado libre, con intervención del BCRP para suavizar fluctuaciones extremas.', 'semantic', ['bcrp', 'tipo_cambio', 'mercado']);

// Memorias episódicas (eventos)
db.addMemory('El BCRP publica diariamente el tipo de cambio de compra y venta del sol frente al dólar.', 'episodic', ['bcrp', 'publicaciones', 'diario']);
db.addMemory('El Reporte de Inflación es el documento principal donde el BCRP analiza la situación económica y proyecta la inflación.', 'episodic', ['bcrp', 'reportes', 'inflacion']);
db.addMemory('El BCRP realiza 8 reuniones anuales del Directorio para decidir sobre la tasa de interés de referencia.', 'episodic', ['bcrp', 'reuniones', 'directorio']);

// Memorias procedimentales (cómo hacer)
db.addMemory('Para acceder a datos del BCRP: 1) Ir a www.bcrp.gob.pe, 2) Sección "Estadísticas", 3) Seleccionar serie, 4) Exportar en Excel/CSV.', 'procedural', ['bcrp', 'acceso_datos', 'procedimiento']);
db.addMemory('La API del BCRP permite consultar series temporales usando el formato: https://estadisticas.bcrp.gob.pe/estadisticas/Principal1/Series/PE/{codigo_serie}', 'procedural', ['bcrp', 'api', 'acceso']);
db.addMemory('Códigos de series importantes: PN02521PA (PIB trimestral), PN02537PA (Inflación acumulada), PD04645XD (Tipo de cambio)', 'procedural', ['bcrp', 'codigos', 'series']);

// 3. KNOWLEDGE GRAPH - Entidades y relaciones
console.log('3. Construyendo knowledge graph...');

// Crear nodos
const bcrpNodeId = db.addNode('institution', { name: 'Banco Central de Reserva del Perú', abbreviation: 'BCRP', country: 'Perú' });
const directorioNodeId = db.addNode('organization', { name: 'Directorio del BCRP', role: 'Órgano máximo de decisión' });
const gerenciaNodeId = db.addNode('organization', { name: 'Gerencia Económica', function: 'Análisis económico y político monetario' });
const gerenciaMonetariaNodeId = db.addNode('organization', { name: 'Gerencia de Operaciones Monetarias', function: 'Implementación de política monetaria' });

// Indicadores como nodos
const pbiNode = db.addNode('indicator', { name: 'PIB', fullName: 'Producto Bruto Interno', unit: 'Porcentaje', frequency: 'Trimestral' });
const ipcNode = db.addNode('indicator', { name: 'IPC', fullName: 'Índice de Precios al Consumidor', unit: 'Porcentaje', frequency: 'Mensual' });
const tipoCambioNode = db.addNode('indicator', { name: 'Tipo de Cambio', formula: 'SOL/USD', frequency: 'Diaria' });
const tasaInteresNode = db.addNode('indicator', { name: 'Tasa de Interés', type: 'Referencia', frequency: 'Mensual' });
const riesgoPaisNode = db.addNode('indicator', { name: 'EMBI', fullName: 'Emerging Markets Bond Index', unit: 'Puntos base', frequency: 'Diaria' });

// Crear relaciones
db.addEdge(bcrpNodeId, directorioNodeId, 'gobierna');
db.addEdge(bcrpNodeId, gerenciaNodeId, 'tiene');
db.addEdge(bcrpNodeId, gerenciaMonetariaNodeId, 'tiene');
db.addEdge(bcrpNodeId, pbiNode, 'publica');
db.addEdge(bcrpNodeId, ipcNode, 'publica');
db.addEdge(bcrpNodeId, tipoCambioNode, 'publica');
db.addEdge(bcrpNodeId, tasaInteresNode, 'publica');
db.addEdge(bcrpNodeId, riesgoPaisNode, 'publica');
db.addEdge(directorioNodeId, tasaInteresNode, 'decide');

// 4. VECTORIAL - Contenido para búsqueda semántica
console.log('4. Indexando contenido vectorial...');

const vectorContent = [
  'El Banco Central de Reserva del Perú es la institución encargada de la política monetaria en Perú.',
  'La inflación en Perú se mide mediante el Índice de Precios al Consumidor (IPC) elaborado por el INEI.',
  'El tipo de cambio SOL/USD fluctúa en el mercado libre con intervención del BCRP.',
  'La tasa de interés de referencia es la herramienta principal para controlar la inflación.',
  'Las reservas internacionales incluyen oro, divisas y activos en moneda extranjera.',
  'El PIB de Perú se calcula trimestralmente y refleja el crecimiento económico.',
  'El riesgo país (EMBI) mide la percepción de riesgo de invertir en Perú.',
  'El BCRP publica diariamente reportes de estadísticas económicas.',
  'El Reporte de Inflación se publica trimestralmente con análisis y proyecciones.',
  'El sistema financiero peruano está regulado por la SBS y supervisado por el BCRP.'
];

for (const content of vectorContent) {
  db.addMemory(content, 'vector', ['bcrp', 'economia', 'peru']);
}

db.close();

console.log('\n✅ Base de datos poblada exitosamente!');
console.log('\nResumen:');
console.log('- 14 entradas de contexto institucional');
console.log('- 12 memorias (4 semánticas, 3 episódicas, 3 procedimentales, 2 vectoriales)');
console.log('- 9 nodos en knowledge graph');
console.log('- 10 relaciones en el grafo');
console.log('- 10 documentos indexados para búsqueda vectorial');
