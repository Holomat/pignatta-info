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

// Versión anterior: carcasa cerrada (Holo 0003.stl), Omron B3W-4050 con tapa redonda y perilla ancha. Solo lo que cambia.
// Va centrada en la misma caja de coordenadas que la actual: x = Y del STL + 2,25 · y = X del STL + 2
export const ANTERIOR = {
  modelo: 'anterior', centro: 8,
  carcasa: { ancho: 68, alto: 109, espesor: 14, canto: 2, filo: 0.5, panel: 2, tapa: [36.2, 53.98, 61.7, 97.7, 1.9] },   // [M] STL · tapa inferior [F]: el STL trae solo el rebaje
  sello: { largo: 78, hondo: 0.7, filo: 0.16 },   // isologo hundido en la tapa de abajo
  usb: { x: 27.4, z: 9.2, ancho: 9.7, alto: 3.95, filo: 0.35, hondo: 3, retiro: 0.7 },   // [F] el STL no la trae: ubicada por la placa (USB-C de 8,94 x 3,2)
  placa: { zSup: 4, espesor: 1.6 },                                                    // [M] los apoyos del STL terminan en z = 4
  botones: { x: [18.7, 36.21, 53.71], y: [51.47, 65.97, 80.47, 94.97],                 // [M] STL
    rAgujero: 6.24, lado: 12, zTapa: 3.55, zGoma: 4.3, alto: 7.3, embolo: 3.8, recorrido: 0.45,        // [M] hoja de datos B3W-4050
    cap: { r: 5.7, rPestana: 6.45, z0: 6.7, pestana: 1.05, alto: 13.6, canto: 0.75 }, rZona: 5.9, zZona: 12.6, zFoco: 17.8 }, // [F] foto y render
  pot: { x: 44.99, y: 25, rAgujero: 5.04, giro: 280 },                                                 // [M] STL
  perilla: { r: 11.3, z0: 14.7, alto: 12, canto: 0.7, valor: 0.41, rFoco: 11.8, zFoco: 26.7 },   // [F] render
  led: { encendido: false },
};

// Modelo naranja: seis láminas de acrílico de 3 mm. La de arriba es entera, con un agujero por botón, y cubre la placa.
// Medido sobre la foto con la distancia entre tornillos (62,1 × 102,7) como escala.
export const NARANJA = {
  modelo: 'naranja', centro: 9,
  laminas: { n: 6, espesor: 3, luz: 0.05, bisel: 0.22, ventana: [7.1, 7.05, 65.4, 101.35, 2.2], muesca: [21.9, 32.9], desde: 3 },   // paso de la ficha USB (cuerpo de hasta 10,6 mm): solo los planos 2 y 3 desde arriba
  placa: { zSup: 7 },                              // misma PCB que el actual: pistas, botones, potenciómetro y pines salen de CONFIG
  botones: { rAgujero: 6.75, lado: 12, zTapa: 3.55, zGoma: 4.3, alto: 7.3, embolo: 3.8, recorrido: 0.45,
    cap: { r: 5.7, rPestana: 6.45, z0: 6.7, pestana: 1.05, alto: 13.6, canto: 0.55 }, rZona: 5.9, zZona: 12.6, zFoco: 20.8 },
  pot: { rAgujero: 5.2 },
  perilla: { aire: 5, zFoco: 33.8, rFoco: 6.4 },
  micro: { cx: 27.4, y0: 7.14, pin: 2.53, ancho: 18, alto: 33, espesor: 1.2, z0: 9.6, radio: 0.5, led: [4, 26.8] },
  tornillos: { sobresale: 0.75, zCabeza: 18.02 },
  led: { encendido: true, color: '#ff1a0a', intensidad: 1.9 },
};

// Modelo cassette: la misma PCB colgada de la tapa de una caja de cassette con cuatro separadores de nailon.
// Escala tomada de la foto de perfil con el largo de la caja (109) como referencia.
export const CASSETTE = {
  modelo: 'cassette', centro: 11,
  estuche: { x: 1.25, y: 1, ancho: 70, alto: 109, z: 15.7, pared: 1.5, piso: 1.5, tapa: 1.3, radio: 1.5, humo: 0.24,   // humo: absorción por mm (0 = incoloro)
    cable: { x: 27.4, r: 7 }, faldon: [19, 91, 9.6] },
  placa: { zSup: 6.4 },
  botones: { rAgujero: 6, lado: 12, zTapa: 3.55, zGoma: 4.3, alto: 7.3, embolo: 3.7, recorrido: 0.45,
    cap: { r: 5.7, rPestana: 6.4, z0: 6.9, pestana: 0.9, alto: 11.6, canto: 0.45 }, rZona: 5.9, zZona: 11, zFoco: 18.2 },
  pot: { rAgujero: 6.5 },
  perilla: { aire: 0.6, color: [0.0, 0.085, 0.24], linea2: 'blanco', zFoco: 28.8, rFoco: 6.4 },   // Davies 1900H azul
  micro: { cx: 27.4, y0: 7.14, pin: 2.53, ancho: 18, alto: 33, espesor: 1.2, z0: 9.2, radio: 0.5, led: [4, 26.8] },
  separador: 5,
  led: { encendido: true, color: '#ff1a0a', intensidad: 1.2 },
};
