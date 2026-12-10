const express = require('express');
const cors = require('cors');
const fs = require('fs');
const path = require('path');

const app = express();
const PORT = process.env.PORT || 3000;

app.use(cors());
app.use(express.json());

// Servir frontend en / y modelos TF.js en /model
app.use(express.static(path.join(__dirname, 'public')));
app.use('/model', express.static(path.join(__dirname, 'model')));

// Lee un CSV y convierte cada fila en un objeto con valores numéricos
function parseCSV(filePath) {
  const raw = fs.readFileSync(filePath, 'utf-8');
  const lines = raw
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0);

  if (lines.length < 2) return [];

  const headers = lines[0].split(',').map((h) => h.trim());
  const rows = [];

  for (let i = 1; i < lines.length; i++) {
    const values = lines[i].split(',').map((v) => v.trim());
    if (values.length !== headers.length) continue;

    const record = { _rowIndex: i };
    for (let j = 0; j < headers.length; j++) {
      const num = Number(values[j]);
      record[headers[j]] = Number.isNaN(num) ? values[j] : num;
    }
    rows.push(record);
  }

  return rows;
}

// Toma 8 filas reales del CSV procurando incluir todas las clases
function pickRepresentativeSample(rows, labelKey, targetClasses, count = 8) {
  const selected = [];
  const usedIndices = new Set();

  // Asegurar al menos una muestra por clase
  const perClass = Math.max(1, Math.floor(count / targetClasses.length));
  for (const cls of targetClasses) {
    let added = 0;
    for (const row of rows) {
      if (row[labelKey] === cls && !usedIndices.has(row._rowIndex)) {
        selected.push(row);
        usedIndices.add(row._rowIndex);
        added++;
        if (added >= perClass || selected.length >= count) break;
      }
    }
  }

  // Completar hasta 8 registros con las filas siguientes
  for (const row of rows) {
    if (selected.length >= count) break;
    if (!usedIndices.has(row._rowIndex)) {
      selected.push(row);
      usedIndices.add(row._rowIndex);
    }
  }

  return selected;
}

app.get('/api/municipal-data', (req, res) => {
  try {
    const tramitesPath = path.join(__dirname, 'data', 'muniyau_tramites_gobpe.csv');
    const curriculosPath = path.join(__dirname, 'data', 'muniyau_curriculos_cas.csv');

    const tramites = parseCSV(tramitesPath);
    const curriculos = parseCSV(curriculosPath);

    const totalTramites = tramites.length;
    const totalCurriculos = curriculos.length;
    const totalExpedientesAnalizados = totalTramites + totalCurriculos;

    const tramitesRegulares = tramites.filter((r) => r.prioridad_clase === 0).length;
    const tramitesUrgentes = tramites.filter((r) => r.prioridad_clase === 1).length;
    const tramitesCriticos = tramites.filter((r) => r.prioridad_clase === 2).length;

    const porcentajeTramitesCriticos =
      totalTramites > 0 ? Number(((tramitesCriticos / totalTramites) * 100).toFixed(2)) : 0;

    const postulantesAptos = curriculos.filter((r) => r.resultado_apto === 1).length;
    const tasaPostulantesAptos =
      totalCurriculos > 0 ? Number(((postulantesAptos / totalCurriculos) * 100).toFixed(2)) : 0;

    const muestraTramites = pickRepresentativeSample(tramites, 'prioridad_clase', [2, 1, 0], 8).map(
      (r) => ({
        codigo_expediente: `EXP-YAU-2026-${String(r._rowIndex).padStart(4, '0')}`,
        nivel_impacto_tupa: r.nivel_impacto_tupa,
        dias_habiles_espera: r.dias_habiles_espera,
        ciudadanos_afectados: r.ciudadanos_afectados,
        requisitos_validados_pct: r.requisitos_validados_pct,
        prioridad_clase: r.prioridad_clase,
      })
    );

    const muestraCurriculos = pickRepresentativeSample(curriculos, 'resultado_apto', [1, 0], 8).map(
      (r) => ({
        codigo_postulante: `CAS-YAU-2026-${String(r._rowIndex).padStart(4, '0')}`,
        experiencia_general_anios: r.experiencia_general_anios,
        experiencia_sector_publico: r.experiencia_sector_publico,
        grado_academico_nivel: r.grado_academico_nivel,
        puntaje_requisitos_cas: r.puntaje_requisitos_cas,
        resultado_apto: r.resultado_apto,
      })
    );

    res.json({
      entidad: 'Municipalidad Provincial de Yau',
      fuente: 'Datos Abiertos TUPA & Convocatorias CAS (gob.pe)',
      estadisticas: {
        totalExpedientesAnalizados,
        totalTramites,
        totalCurriculos,
        tramitesRegulares,
        tramitesUrgentes,
        tramitesCriticos,
        porcentajeTramitesCriticos,
        postulantesAptos,
        tasaPostulantesAptos,
      },
      muestras: {
        tramites: muestraTramites,
        curriculos: muestraCurriculos,
      },
    });
  } catch (error) {
    console.error('Error al leer datasets municipales:', error);
    res.status(500).json({
      error: 'No se pudieron procesar los archivos CSV municipales.',
      detalle: error.message,
    });
  }
});

app.listen(PORT, () => {
  console.log(`MuniYau OS corriendo en http://localhost:${PORT}`);
});
