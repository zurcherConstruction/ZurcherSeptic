import React from 'react';
import { FaTint, FaFilter, FaTractor, FaFileSignature, FaWhatsapp } from 'react-icons/fa';
// Imagen optimizada (WebP) en 4 tamaños: el navegador baja solo el que necesita según la pantalla
// (2560 = pantallas grandes / alta densidad). Original: src/assets/landing/wellImage.jpeg
import wellWater800 from '../../assets/landing/well-water-filtration-800.webp';
import wellWater1280 from '../../assets/landing/well-water-filtration-1280.webp';
import wellWater1774 from '../../assets/landing/well-water-filtration-1774.webp';
import wellWater2560 from '../../assets/landing/well-water-filtration-2560.webp';

const WHATSAPP_NUMBER = '19546368200';
const WHATSAPP_MESSAGE = "Hello, I'm interested in a well pump / water filtration system.";

const FEATURES = [
  { icon: FaTint, title: 'Well Pumps', text: 'Well pumps and pressure tanks for reliable water pressure.' },
  { icon: FaFilter, title: 'Water Filtration', text: 'Filtration sized to your well water, for the whole property.' },
  { icon: FaTractor, title: 'Homes, Farms & Businesses', text: 'For any Florida property that relies on a private well.' },
  { icon: FaFileSignature, title: 'Written Quote First', text: 'Scope of work and price in writing before we start.' },
];

/**
 * 💧 Sección "Well Water Filtration & Pump Systems" de la landing
 * La imagen (que ya trae el título) es la protagonista: banner de ancho completo, y el texto va en una
 * tarjeta que se monta sobre la parte de abajo de la imagen. Fondo azul para contrastar con la sección
 * blanca de arriba y la gris oscura de contacto de abajo.
 * onQuoteClick: abre el modal de cotización de la página
 */
const WellWaterSection = ({ onQuoteClick }) => (
  <section id="well-water" className="relative overflow-hidden bg-gradient-to-b from-blue-950 via-blue-900 to-sky-800 scroll-mt-20">
    {/* Imagen protagonista, de borde a borde */}
    <div className="relative">
      <img
        src={wellWater1280}
        srcSet={`${wellWater800} 800w, ${wellWater1280} 1280w, ${wellWater1774} 1774w, ${wellWater2560} 2560w`}
        sizes="100vw"
        width={1774}
        height={887}
        loading="lazy"
        decoding="async"
        alt="Zurcher Construction — Well water filtration and pump systems: wellhead, pressure tank and water filtration system installed on a Florida property"
        className="block w-full h-auto"
      />
      {/* Etiqueta sobre la imagen */}
      <span className="absolute top-3 right-3 sm:top-5 sm:right-5 inline-flex items-center gap-2 rounded-full bg-blue-950/80 px-3 py-1 sm:px-4 sm:py-1.5 text-[11px] sm:text-sm font-semibold uppercase tracking-wider text-white shadow-lg backdrop-blur-sm">
        <FaTint className="h-3 w-3 sm:h-3.5 sm:w-3.5 text-sky-300" /> New Service
      </span>
      {/* Fundido de la imagen hacia el azul de la sección */}
      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-16 sm:h-24 bg-gradient-to-t from-blue-950 to-transparent" />
    </div>

    {/* Tarjeta de contenido, montada sobre la imagen */}
    <div className="relative px-4 pb-16 lg:pb-24">
      <div className="pointer-events-none absolute -bottom-32 -left-32 h-96 w-96 rounded-full bg-sky-400/20 blur-3xl" />

      <div className="relative max-w-6xl mx-auto -mt-6 sm:-mt-12 lg:-mt-20 rounded-2xl bg-white/10 p-6 sm:p-8 lg:p-10 shadow-2xl ring-1 ring-white/20 backdrop-blur-md">
        {/* En celular el texto de la imagen se ve chico: se repite el título. En pantallas grandes queda solo para buscadores. */}
        <h2 className="text-2xl sm:text-3xl font-bold text-white mb-4 lg:sr-only">
          Well Water Filtration &amp; Pump Systems
        </h2>

        <div className="grid lg:grid-cols-2 gap-8 lg:gap-12 items-start">
          {/* Texto + botones */}
          <div>
            <p className="text-lg lg:text-xl text-white leading-relaxed">
              <strong className="font-semibold">Zurcher Construction</strong> supplies and installs well pumps and water
              filtration systems for Florida homes, farms, and businesses that rely on private wells.
            </p>
            <p className="mt-4 text-base lg:text-lg text-sky-100 leading-relaxed">
              Whether you&apos;re planning a new build or upgrading an existing system, you&apos;ll receive a written quote
              detailing the work and the price before installation begins.
            </p>

            <div className="mt-8 flex flex-col sm:flex-row gap-3">
              <button
                type="button"
                onClick={onQuoteClick}
                className="inline-flex items-center justify-center rounded-lg bg-white px-6 py-3 font-semibold text-blue-900 shadow-lg hover:bg-sky-50 transition-colors"
              >
                Request a Free Quote
              </button>
              <a
                href={`https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(WHATSAPP_MESSAGE)}`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center justify-center gap-2 rounded-lg bg-green-600 px-6 py-3 font-semibold text-white shadow-lg hover:bg-green-700 transition-colors"
              >
                <FaWhatsapp className="h-5 w-5" /> Ask on WhatsApp
              </a>
            </div>
          </div>

          {/* Beneficios */}
          <div className="grid sm:grid-cols-2 gap-4">
            {FEATURES.map(({ icon: Icon, title, text }) => (
              <div key={title} className="flex gap-3 rounded-xl bg-blue-950/40 p-4 ring-1 ring-white/15">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-sky-400 text-blue-950">
                  <Icon className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="font-semibold text-white leading-tight">{title}</h3>
                  <p className="mt-1 text-sm text-sky-100 leading-snug">{text}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  </section>
);

export default WellWaterSection;
