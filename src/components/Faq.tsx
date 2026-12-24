import { BarChart3, CircleHelp, X } from 'lucide-react';
import { useRef } from 'react';

function ControlLabel({ label, summary = false }: { label: string; summary?: boolean }) {
  return <strong className="faq-control">{summary && <BarChart3 size={13} aria-hidden="true" />}{label}</strong>;
}

const sections = [
  {
    title: 'Estadísticas y cobertura',
    questions: [
      {
        question: '¿Qué estadísticas incluye la app?',
        answer: <>El{' '}<ControlLabel label="Resumen" summary />{' '}muestra partidos, victorias, empates, derrotas y goles a favor y en contra a partir de las fichas y sus marcadores. Cuando hay eventos registrados, también muestra goles individuales, asistencias, tiros, penales y tarjetas. Las fichas detalladas pueden incluir alineaciones, cambios, mapas de tiros, xG, córners, faltas y precisión de pase.</>,
      },
      {
        question: '¿Qué estadísticas quedan fuera?',
        answer: 'El historial externo está desactivado. La app no consulta carreras completas, ligas en vivo ni estadísticas de encuentros ajenos al catálogo. Tampoco ofrece seguimiento GPS, distancias recorridas o posiciones de todos los jugadores durante el partido.',
      },
      {
        question: '¿Por qué algunos partidos solo tienen un marcador?',
        answer: 'La cobertura varía por fuente y por encuentro. Algunas fichas históricas tienen fecha, equipos, fase y resultado. Otras también tienen alineaciones y eventos. Una ficha puede tener goles publicados por Footballia aunque no disponga de un registro detallado de las demás jugadas.',
      },
      {
        question: <>¿Qué significa que figure un cero en el{' '}<ControlLabel label="Resumen" summary />?</>,
        answer: 'El cero cuenta lo registrado en la selección. Por ejemplo, cero asistencias puede significar que las fichas elegidas no tienen ese dato. Mirá cuántos partidos tienen eventos y consultá la ficha antes de interpretar el total.',
      },
      {
        question: '¿De dónde salen los datos?',
        answer: 'Hudl StatsBomb Open Data aporta alineaciones y eventos detallados, incluidas las coordenadas para dibujar los mapas de tiros. Fútbol Argentino Data, Datina, OpenFootball y otras fuentes históricas aportan fichas y marcadores. Footballia aporta enlaces a grabaciones y, en algunos encuentros, marcas de gol.',
      },
    ],
  },
  {
    title: 'Búsqueda y resúmenes',
    questions: [
      {
        question: '¿Cómo consulto el historial de un jugador o equipo?',
        answer: <>Elegí un jugador o equipo en{' '}<ControlLabel label="Filtros" />{' '}y abrí{' '}<ControlLabel label="Resumen" summary />. Podés acotar por competición, temporada o rival. Las cifras corresponden a los partidos seleccionados del catálogo y cambian al aplicar filtros.</>,
      },
      {
        question: '¿Por qué un jugador aparece en menos partidos que en su carrera?',
        answer: 'Para encontrarlo, la ficha tiene que identificarlo en una alineación o en las jugadas registradas. Si un partido está cargado con solo el resultado, la app no puede atribuirle una aparición.',
      },
      {
        question: '¿Cómo encuentro un partido o una jugada concreta?',
        answer: <>Usá el buscador o combiná los filtros de Equipos, Competición y Edición. Para buscar jugadas, usá filtros como{' '}<ControlLabel label="Goleador" />{' '}u{' '}<ControlLabel label="Ocasiones" />. Esos filtros dependen de los eventos registrados en cada ficha.</>,
      },
    ],
  },
  {
    title: 'Videos y saltos a jugadas',
    questions: [
      {
        question: '¿Dónde veo cuántos partidos tienen video por competición y edición?',
        answer: <>Abrí{' '}<ControlLabel label="Cobertura del catálogo" />{' '}y elegí una competición. Cada edición muestra cuántos partidos tienen grabación vinculada, cuántos tienen un enlace a Footballia y cuántos carecen de grabación registrada. Podés desplegar cada grupo y abrir sus fichas.</>,
      },
      {
        question: '¿Cómo sé qué partidos tienen video en el reproductor?',
        answer: <>El ícono de película indica una grabación vinculada que se abre con{' '}<ControlLabel label="Ver partido" />. El ícono de enlace externo lleva a la ficha en Footballia. Para ver solo grabaciones del reproductor, activá{' '}<ControlLabel label="Solo con grabación vinculada" />{' '}en{' '}<ControlLabel label="Filtros" />{' '}→ Video. Usá{' '}<ControlLabel label="Solo con video y saltos a jugadas" />{' '}para encontrar partidos con al menos una jugada sincronizada.</>,
      },
      {
        question: '¿Por qué un partido con video tiene pocos saltos a jugadas?',
        answer: <>Un enlace de video y una referencia de tiempo son datos distintos. Algunos goles traen un enlace al segundo indicado por Footballia. Otros saltos se estiman a partir del reloj del partido cuando hay una referencia compatible. Si falta sincronización, podés calibrarla en{' '}<ControlLabel label="Grabación y tiempos" />.</>,
      },
      {
        question: '¿Cómo cambio de parte en una grabación dividida?',
        answer: <>En el reproductor usá el selector{' '}<ControlLabel label="Parte" />{' '}o los botones{' '}<ControlLabel label="Anterior" />{' '}y{' '}<ControlLabel label="Siguiente" />. Si guardaste solo parte de una grabación del catálogo, el botón{' '}<ControlLabel label="Agregar partes del catálogo" />{' '}recupera los archivos disponibles para esa lista.</>,
      },
      {
        question: '¿Puedo agregar mis propias grabaciones?',
        answer: <>Sí. En la ficha, abrí{' '}<ControlLabel label="Vincular video" />{' '}y entrá a{' '}<ControlLabel label="Grabación y tiempos" />. Podés asociar enlaces o archivos de tu equipo. La configuración queda guardada en ese navegador y los archivos locales se guardan en IndexedDB.</>,
      },
      {
        question: '¿Qué hago si un video remoto no carga?',
        answer: <>Probá{' '}<ControlLabel label="Reintentar" />{' '}en el reproductor. Si sigue fallando y la ficha tiene un enlace a Footballia, abrí la página de origen para comprobar la disponibilidad. Un enlace guardado puede cambiar o dejar de funcionar.</>,
      },
    ],
  },
];

export function Faq() {
  const dialog = useRef<HTMLDialogElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);

  return <>
    <button ref={trigger} type="button" className="small-button" aria-haspopup="dialog" onClick={() => dialog.current?.showModal()}>
      <CircleHelp size={16} aria-hidden="true" /> F.A.Q.
    </button>
    <dialog ref={dialog} className="faq-dialog" aria-labelledby="faq-title" onClose={() => trigger.current?.focus()}>
      <div className="faq-heading">
        <h2 id="faq-title">Preguntas frecuentes</h2>
        <form method="dialog">
          <button type="submit" className="small-button" aria-label="Cerrar preguntas frecuentes"><X size={16} aria-hidden="true" /> Cerrar</button>
        </form>
      </div>
      <div className="faq-body">
        {sections.map(section => <section className="faq-section" key={section.title}>
          <h3>{section.title}</h3>
          {section.questions.map(({ question, answer }, index) => <details key={index}>
            <summary>{question}</summary>
            <p>{answer}</p>
          </details>)}
        </section>)}
      </div>
    </dialog>
  </>;
}
