// Todas las medidas en mm. Sistema del objeto: x derecha, y abajo, z hacia el espectador; origen en la
// esquina superior izquierda del acrílico; z = 0 en la cara inferior de la base.
// [M] medido (PDF, Gerber, hoja de datos) · [F] estimado en fotos
export const CONFIG = {
  caja: { ancho: 72.5, alto: 113, espesor: 2, luzEntreCapas: 0.04, bisel: 0.3 },      // [M] contorno · [F] espesor
  placa: { x: 7.25, y: 7.2, ancho: 58, alto: 94, radio: 2, espesor: 1.6, zSup: 5.92, holgura: 0.1, // [M] · [F] z
    agujeros: [[9.75, 9.7], [62.75, 9.7], [9.75, 98.7], [62.75, 98.7]], rAgujero: 1.25 },
  botones: { x: [18.47, 36.25, 54.03], y: [47.85, 63.09, 78.33, 93.57],                // [M]
    lado: 12, zTapa: 3.55, alto: 4.3, rEmbolo: 3.55, recorrido: 0.6 },                 // [M] recorrido real 0,3
  pot: { x: 45, y: 22.5, x0: 40, x1: 50.8, ancho: 10, alto: 6.8, rEje: 3, largoEje: 20, plano: 7, xPines: 52, giro: 280 }, // [M] · [F] x0/x1
  perilla: { rBase: 5.95, rTope: 5.5, alto: 15, aire: 1, estrias: 8, linea: [5.2, 0.8], valor: 0.41 },   // [F]
  bitc: { cx: 27.4, y0: 6, ancho: 18, alto: 33, espesor: 1, z0: 8.5, radio: 1.6 },     // [F]
  tornillos: { x: [5.3, 67.38], y: [5.2, 107.9], rCabeza: 2.35, altoCabeza: 1.7, rRosca: 1.25, tuerca: 5.4, altoTuerca: 2, sobresale: 0.75, cruz: [1.2, 0.56, 0.9] }, // [M] centros · [F]
  uso: 1,                                         // desgaste: 0 = recién salido de fábrica, 1 = normal
  sombraPiso: false,
  ambiente: 'estudio',                            // 'estudio' | 'atmosfera' (los reflejos toman el degradado del sitio)
  led: { encendido: true, color: '#ffffff', intensidad: 1 },
  acrilico: { modo: 'transparencia' },            // 'transparencia' | 'transmision'
  fondo: '#d6d7d8',
  mapeo: 'Neutral',                               // Neutral | AgX | ACESFilmic | Reinhard | Cineon | Linear
  exposicion: 1,
  camara: { focal: 85, azimut: 24, polar: 42 },   // focal equivalente a 35 mm
};
