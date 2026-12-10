import { useEffect, useMemo, useRef, useState, useCallback } from 'react';
import { useParams, useSearchParams, Link } from 'react-router-dom';
import {
  FaPhoneAlt, FaSms, FaPlay, FaTimes, FaChevronLeft, FaChevronRight, FaMapMarkerAlt, FaCamera,
  FaArrowRight, FaChevronDown, FaQuoteLeft, FaShieldAlt, FaClipboardCheck, FaAward, FaFileAlt,
  FaExpand, FaArrowsAltH, FaCheck, FaExternalLinkAlt,
} from 'react-icons/fa';
import api from '../../utils/axios';
import logo from '/logo.png';
import heroFallback from '../../assets/landing/atuPortada.jpeg';
import imgAtu from '../../assets/landing/1.jpeg';
import imgMaintenance from '../../assets/landing/2.jpeg';
import imgConventional from '../../assets/landing/3.jpeg';
import imgRepair from '../../assets/landing/7.jpeg';
import imgReplacement from '../../assets/landing/tanqueinstalado.jpeg';
import imgDrainfield from '../../assets/landing/drainfield.jpeg';
import imgFiltration from '../../assets/landing/well-water-filtration-800.webp';
import SEOHelmet from '../SEO/SEOHelmet';
import ScheduleQuoteModal from '../Landing/ScheduleQuoteModal';
import { CATEGORY_EN, PHONE_DISPLAY, PHONE_TEL, DEMO_PORTAL_PATH, firstName } from './showcaseShared';

// 🎬 Portafolio público para ventas: /our-work y /our-work/:code (enlace personal de un cliente)

const BEFORE = 'foto previa del lugar';
const INSTALLED = 'sistema instalado';
const FINISHED = 'trabajo cubierto';

const coverOf = (project) =>
  project.photos.find(p => p.stage === INSTALLED) || project.photos.find(p => p.stage === FINISHED) || project.photos[0];

const formatDuration = (s) => {
  if (!s) return null;
  const m = Math.floor(s / 60);
  return `${m}:${String(Math.round(s % 60)).padStart(2, '0')}`;
};

// Aparece suave al entrar en pantalla
function Reveal({ children, delay = 0, className = '' }) {
  const ref = useRef(null);
  const [shown, setShown] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof IntersectionObserver === 'undefined') { setShown(true); return undefined; }
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { setShown(true); io.disconnect(); } }, { threshold: 0.12 });
    io.observe(el);
    // Por si el navegador no avisa (algunos celulares viejos): mostrar igual
    const t = setTimeout(() => setShown(true), 2500);
    return () => { io.disconnect(); clearTimeout(t); };
  }, []);
  return (
    <div
      ref={ref}
      style={{ transitionDelay: `${delay}ms` }}
      className={`transition-all duration-700 ease-out ${shown ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-8'} ${className}`}
    >
      {children}
    </div>
  );
}

// ── Visor a pantalla completa ───────────────────────────────────────────────
function Lightbox({ slides, index, onClose, onIndex }) {
  const touchX = useRef(null);
  const slide = slides[index];
  const go = useCallback((d) => onIndex((index + d + slides.length) % slides.length), [index, slides.length, onIndex]);

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'Escape') onClose();
      if (e.key === 'ArrowRight') go(1);
      if (e.key === 'ArrowLeft') go(-1);
    };
    window.addEventListener('keydown', onKey);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { window.removeEventListener('keydown', onKey); document.body.style.overflow = overflow; };
  }, [go, onClose]);

  if (!slide) return null;
  return (
    <div
      className="fixed inset-0 z-[300] bg-black/95 flex flex-col"
      onTouchStart={(e) => { touchX.current = e.touches[0].clientX; }}
      onTouchEnd={(e) => {
        if (touchX.current == null) return;
        const dx = e.changedTouches[0].clientX - touchX.current;
        if (Math.abs(dx) > 50) go(dx < 0 ? 1 : -1);
        touchX.current = null;
      }}
    >
      <div className="flex items-center justify-between px-4 md:px-6 py-3 text-white">
        <div className="min-w-0">
          {slide.label && (
            <span className="inline-block text-[11px] font-semibold uppercase tracking-wider bg-cyan-400 text-slate-900 px-2 py-0.5 rounded-full mr-2">
              {slide.label}
            </span>
          )}
          <span className="font-semibold">{slide.title}</span>
          {slide.caption && <span className="text-white/60 ml-2 text-sm">{slide.caption}</span>}
        </div>
        <div className="flex items-center gap-4 shrink-0">
          <span className="text-white/60 text-sm tabular-nums">{index + 1} / {slides.length}</span>
          <button onClick={onClose} className="p-2 rounded-full hover:bg-white/10" aria-label="Close"><FaTimes size={20} /></button>
        </div>
      </div>

      <div className="relative flex-1 flex items-center justify-center px-2 md:px-16 pb-4 min-h-0">
        {slide.type === 'video' ? (
          <video key={slide.src} src={slide.src} poster={slide.poster} controls autoPlay playsInline
            className="max-h-full max-w-full rounded-lg shadow-2xl"
            onError={(e) => { if (slide.fallback && e.currentTarget.src !== slide.fallback) e.currentTarget.src = slide.fallback; }}
          />
        ) : (
          <img key={slide.src} src={slide.src} alt={slide.title || ''} className="max-h-full max-w-full object-contain rounded-lg shadow-2xl sc-zoom-in" />
        )}
        {slides.length > 1 && (
          <>
            <button onClick={() => go(-1)} aria-label="Previous"
              className="hidden md:flex absolute left-4 top-1/2 -translate-y-1/2 w-12 h-12 items-center justify-center rounded-full bg-white/10 hover:bg-white/25 text-white backdrop-blur">
              <FaChevronLeft />
            </button>
            <button onClick={() => go(1)} aria-label="Next"
              className="hidden md:flex absolute right-4 top-1/2 -translate-y-1/2 w-12 h-12 items-center justify-center rounded-full bg-white/10 hover:bg-white/25 text-white backdrop-blur">
              <FaChevronRight />
            </button>
          </>
        )}
      </div>

      {slides.length > 1 && (
        <div className="flex gap-2 overflow-x-auto px-4 pb-4 justify-start md:justify-center">
          {slides.map((s, i) => (
            <button key={s.src + i} onClick={() => onIndex(i)}
              className={`relative shrink-0 w-16 h-12 md:w-20 md:h-14 rounded-md overflow-hidden ring-2 transition ${i === index ? 'ring-cyan-400 opacity-100' : 'ring-transparent opacity-50 hover:opacity-90'}`}>
              <img src={s.poster || s.src} alt="" className="w-full h-full object-cover" loading="lazy" />
              {s.type === 'video' && <FaPlay className="absolute inset-0 m-auto text-white text-xs drop-shadow" />}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

// ── Antes / después con barra deslizable ────────────────────────────────────
function BeforeAfter({ before, after }) {
  const [pos, setPos] = useState(50);
  return (
    <div className="relative w-full aspect-[4/3] md:aspect-[16/9] rounded-3xl overflow-hidden shadow-2xl select-none bg-slate-800">
      <img src={after} alt="After" className="absolute inset-0 w-full h-full object-cover" draggable={false} />
      <img src={before} alt="Before" className="absolute inset-0 w-full h-full object-cover"
        style={{ clipPath: `inset(0 ${100 - pos}% 0 0)` }} draggable={false} />
      <span className="absolute top-4 left-4 bg-black/60 text-white text-xs font-bold uppercase tracking-wider px-3 py-1 rounded-full backdrop-blur">Before</span>
      <span className="absolute top-4 right-4 bg-cyan-400 text-slate-900 text-xs font-bold uppercase tracking-wider px-3 py-1 rounded-full">After</span>
      <div className="absolute inset-y-0 pointer-events-none" style={{ left: `${pos}%` }}>
        <div className="absolute inset-y-0 -translate-x-1/2 w-1 bg-white shadow-[0_0_12px_rgba(0,0,0,0.5)]" />
        <div className="absolute top-1/2 -translate-x-1/2 -translate-y-1/2 w-12 h-12 rounded-full bg-white text-slate-800 flex items-center justify-center shadow-xl">
          <FaArrowsAltH />
        </div>
      </div>
      <input type="range" min="0" max="100" value={pos} onChange={(e) => setPos(Number(e.target.value))}
        aria-label="Drag to compare before and after"
        className="absolute inset-0 w-full h-full opacity-0 cursor-ew-resize" />
    </div>
  );
}

// ── Tarjeta de proyecto ─────────────────────────────────────────────────────
function ProjectCard({ project, onOpen, big }) {
  const cover = coverOf(project);
  const hasBefore = project.photos.some(p => p.stage === BEFORE);
  return (
    <button onClick={onOpen}
      className={`group relative w-full h-full text-left rounded-3xl overflow-hidden bg-slate-800 shadow-lg hover:shadow-2xl hover:shadow-cyan-500/10 transition-all duration-500 ${big ? 'min-h-[420px] md:min-h-[560px]' : 'min-h-[300px]'}`}>
      <img src={cover?.thumb} alt={project.title} loading="lazy"
        className="absolute inset-0 w-full h-full object-cover transition-transform duration-[1200ms] ease-out group-hover:scale-110" />
      <div className="absolute inset-0 bg-gradient-to-t from-slate-950 via-slate-950/30 to-transparent" />
      <div className="absolute top-4 left-4 right-4 flex flex-wrap gap-2">
        {project.featured && (
          <span className="text-[11px] font-bold uppercase tracking-wider bg-amber-400 text-slate-900 px-2.5 py-1 rounded-full">Featured</span>
        )}
        {project.category && (
          <span className="text-[11px] font-semibold uppercase tracking-wider bg-white/15 text-white px-2.5 py-1 rounded-full backdrop-blur-md border border-white/20">
            {CATEGORY_EN[project.category]}
          </span>
        )}
      </div>
      <div className="absolute bottom-0 inset-x-0 p-5 md:p-6">
        <h3 className={`font-bold text-white leading-tight drop-shadow ${big ? 'text-2xl md:text-4xl' : 'text-xl'}`}>{project.title}</h3>
        <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-slate-200">
          {project.city && <span className="flex items-center gap-1.5"><FaMapMarkerAlt className="text-cyan-300" />{project.city}, FL</span>}
          <span className="flex items-center gap-1.5"><FaCamera className="text-cyan-300" />{project.photos.length} {project.photos.length === 1 ? 'photo' : 'photos'}</span>
          {hasBefore && <span className="text-cyan-200">Before &amp; after</span>}
        </div>
        {big && project.description && <p className="mt-3 text-slate-200/90 max-w-xl line-clamp-2">{project.description}</p>}
        <span className="mt-4 inline-flex items-center gap-2 text-sm font-semibold text-white opacity-80 group-hover:opacity-100 group-hover:gap-3 transition-all">
          View project <FaArrowRight className="text-cyan-300" />
        </span>
      </div>
    </button>
  );
}

// ── Tarjeta de video ────────────────────────────────────────────────────────
function VideoCard({ item, onOpen }) {
  const ref = useRef(null);
  return (
    <button onClick={onOpen}
      onMouseEnter={() => ref.current?.play().catch(() => {})}
      onMouseLeave={() => { if (ref.current) { ref.current.pause(); ref.current.currentTime = 0; } }}
      className="group relative shrink-0 snap-start w-64 md:w-80 aspect-[3/4] rounded-3xl overflow-hidden bg-slate-800 shadow-lg">
      <video ref={ref} src={item.large} poster={item.thumb} muted loop playsInline preload="none"
        className="absolute inset-0 w-full h-full object-cover transition-transform duration-700 group-hover:scale-105" />
      <div className="absolute inset-0 bg-gradient-to-t from-slate-950/90 via-transparent to-transparent" />
      <div className="absolute inset-0 flex items-center justify-center">
        <span className="w-16 h-16 rounded-full bg-white/20 backdrop-blur-md border border-white/40 flex items-center justify-center text-white group-hover:scale-110 group-hover:bg-cyan-400 group-hover:text-slate-900 transition-all duration-300">
          <FaPlay className="ml-1" />
        </span>
      </div>
      <div className="absolute bottom-0 inset-x-0 p-4 text-left">
        <div className="text-white font-semibold leading-snug">{item.title || 'On the job'}</div>
        <div className="text-xs text-slate-300 mt-1 flex gap-3">
          {item.city && <span>{item.city}, FL</span>}
          {formatDuration(item.duration) && <span>{formatDuration(item.duration)}</span>}
        </div>
      </div>
    </button>
  );
}

// ── Servicios ───────────────────────────────────────────────────────────────
// Cada tarjeta usa las fotos/videos etiquetados con esa categoría en el panel (Work Portfolio).
// Si todavía no hay, usa la imagen de la landing; sin ninguna imagen, la tarjeta no se muestra.
const SERVICES = [
  { key: 'atu', title: 'ATU Systems', text: 'Aerobic treatment units for lots that need a higher level of treatment.', fallback: imgAtu },
  { key: 'conventional', title: 'Conventional Systems', text: 'New septic systems designed for your property, permitted and inspected.', fallback: imgConventional },
  { key: 'drainfield', title: 'Drain Fields', text: 'Inspection, repair and replacement of drain fields.', fallback: imgDrainfield },
  { key: 'replacement', title: 'System Replacement', text: 'When repairs are no longer viable: removal, new system and final certification.', fallback: imgReplacement },
  { key: 'maintenance', title: 'Maintenance', text: 'Scheduled ATU service to keep your system running and compliant.', fallback: imgMaintenance },
  { key: 'repair', title: 'Repairs', text: 'Fast, reliable repairs — alarms, lids, lines, pumps and more.', fallback: imgRepair },
  { key: 'pumping', title: 'Septic Pumping', text: 'Tank pump-outs with our own truck.' },
  { key: 'pumps', title: 'Pumps', text: 'Effluent, lift and water pump installation and replacement.' },
  { key: 'filtration', title: 'Water Filtration', text: 'Well water filtration systems for cleaner water at home.', fallback: imgFiltration },
  { key: 'commercial', title: 'Commercial', text: 'Septic solutions for commercial properties.' },
];

function ServiceCard({ service, onOpen, onQuote }) {
  const hasMedia = service.media.length > 0;
  return (
    <button onClick={hasMedia ? onOpen : onQuote}
      className="group relative block w-full aspect-[4/5] rounded-3xl overflow-hidden bg-slate-800 text-left shadow-xl">
      <img src={service.cover} alt={service.title} loading="lazy"
        className="absolute inset-0 w-full h-full object-cover transition-transform duration-700 group-hover:scale-105" />
      <div className="absolute inset-0 bg-gradient-to-t from-slate-950 via-slate-950/40 to-transparent" />
      {service.hasVideo && (
        <span className="absolute top-4 right-4 w-9 h-9 rounded-full bg-white/20 backdrop-blur border border-white/30 flex items-center justify-center text-white text-xs">
          <FaPlay className="ml-0.5" />
        </span>
      )}
      <div className="absolute bottom-0 inset-x-0 p-4 md:p-5">
        <h3 className="text-base md:text-xl font-bold text-white leading-tight">{service.title}</h3>
        <p className="hidden sm:block mt-1.5 text-sm text-slate-300 leading-snug line-clamp-2">{service.text}</p>
        <span className="mt-2 md:mt-3 inline-flex items-center gap-2 text-xs md:text-sm font-semibold text-cyan-300 group-hover:gap-3 transition-all">
          {hasMedia ? 'See our work' : 'Ask about it'} <FaArrowRight />
        </span>
      </div>
    </button>
  );
}

const TRUST = [
  { icon: FaShieldAlt, title: 'Licensed & insured', text: 'Septic contractors licensed in Florida.' },
  { icon: FaFileAlt, title: 'Permits handled', text: 'We take care of the permit process for you.' },
  { icon: FaClipboardCheck, title: 'Start to finish', text: 'Permit, installation and final inspection — one team.' },
  { icon: FaAward, title: 'Workmanship warranty', text: 'Our installations come with a warranty.' },
];

export default function ShowcasePage() {
  const { code } = useParams();
  const [params] = useSearchParams();
  const preview = params.get('preview') === '1';

  const [data, setData] = useState({ items: [], projects: [] });
  const [link, setLink] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [cat, setCat] = useState('all');
  const [viewer, setViewer] = useState(null); // { slides, index }
  const [quoteOpen, setQuoteOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 40);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    let alive = true;
    (async () => {
      setLoading(true);
      try {
        const [show, linkRes] = await Promise.all([
          api.get('showcase'),
          code ? api.get(`showcase/link/${encodeURIComponent(code)}`).catch(() => null) : null,
        ]);
        if (!alive) return;
        setData({ items: show.data.items || [], projects: show.data.projects || [], stats: show.data.stats || null });
        const l = linkRes?.data?.link || null;
        setLink(l);
        if (l?.category) setCat(l.category);
      } catch {
        if (alive) setError(true);
      } finally {
        if (alive) setLoading(false);
      }
    })();
    return () => { alive = false; };
  }, [code]);

  // Contar la visita del cliente (una vez por sesión; no cuando lo abre alguien de la empresa desde el panel)
  useEffect(() => {
    if (!code || preview || !link) return;
    const key = `showcase:viewed:${code}`;
    try { if (sessionStorage.getItem(key)) return; sessionStorage.setItem(key, '1'); } catch { /* sin sessionStorage */ }
    api.post(`showcase/link/${encodeURIComponent(code)}/view`).catch(() => {});
  }, [code, preview, link]);

  const { items, projects } = data;
  const videos = items.filter(i => i.type === 'video');
  const photos = items.filter(i => i.type === 'image');

  const categories = useMemo(() => {
    const counts = {};
    [...projects, ...items].forEach(x => { if (x.category) counts[x.category] = (counts[x.category] || 0) + 1; });
    return Object.keys(CATEGORY_EN).filter(k => counts[k]).map(k => ({ key: k, label: CATEGORY_EN[k], count: counts[k] }));
  }, [projects, items]);

  const inCat = (x) => cat === 'all' || x.category === cat;
  const shownProjects = projects.filter(inCat);
  const shownVideos = videos.filter(inCat);
  const shownPhotos = photos.filter(inCat);

  const comparison = useMemo(() => {
    const pool = [...shownProjects, ...projects];
    for (const p of pool) {
      const before = p.photos.find(ph => ph.stage === BEFORE);
      const after = p.photos.find(ph => ph.stage === FINISHED) || p.photos.find(ph => ph.stage === INSTALLED);
      if (before && after) return { project: p, before: before.large, after: after.large };
    }
    return null;
  }, [shownProjects, projects]);

  // Servicios: fotos/videos de la galería con esa categoría + fotos de los proyectos de esa categoría
  const services = useMemo(() => SERVICES.map((s) => {
    const own = items.filter(i => i.category === s.key).sort((a, b) => (b.featured - a.featured));
    const fromProjects = projects.filter(p => p.category === s.key).flatMap(p => p.photos.map(ph => ({
      type: 'image', url: ph.url, large: ph.large, thumb: ph.thumb, title: p.title, city: p.city,
    })));
    const media = [...own, ...fromProjects];
    const coverPhoto = own.find(i => i.type === 'image')
      || projects.filter(p => p.category === s.key).map(coverOf).find(Boolean)
      || own.find(i => i.type === 'video');
    const cover = coverPhoto?.thumb || s.fallback;
    return { ...s, media, cover, hasVideo: own.some(i => i.type === 'video') };
  }).filter(s => s.cover), [items, projects]);

  const heroVideo = videos.find(v => v.featured) || videos[0];
  // Los videos verticales (de celular) van en un marco a la derecha; los horizontales, de fondo
  const portraitVideo = heroVideo && heroVideo.height > heroVideo.width ? heroVideo : null;
  const backgroundVideo = heroVideo && !portraitVideo ? heroVideo : null;
  const heroImage = projects[0] ? coverOf(projects[0])?.large : heroFallback;

  const openProject = (p, index = 0) => setViewer({
    index,
    slides: p.photos.map(ph => ({
      type: 'image', src: ph.large, poster: ph.thumb, title: p.title, label: ph.stageLabel, caption: p.city ? `${p.city}, FL` : '',
    })),
  });
  const openMedia = (list, index) => setViewer({
    index,
    slides: list.map(m => ({
      type: m.type, src: m.type === 'video' ? m.large : m.large, fallback: m.url, poster: m.thumb,
      title: m.title || (m.type === 'video' ? 'On the job' : 'Our work'), caption: m.city ? `${m.city}, FL` : '',
    })),
  });

  const name = link?.recipientName;
  const first = firstName(name);
  const scrollTo = (id) => document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });

  return (
    <div className="min-h-screen bg-slate-950 text-white font-sans">
      <style>{`
        @keyframes sc-kenburns { from { transform: scale(1.08); } to { transform: scale(1.0); } }
        @keyframes sc-zoom { from { opacity: 0; transform: scale(.96); } to { opacity: 1; transform: scale(1); } }
        @keyframes sc-bounce { 0%,100% { transform: translateY(0); } 50% { transform: translateY(8px); } }
        .sc-kenburns { animation: sc-kenburns 14s ease-out both; }
        .sc-zoom-in { animation: sc-zoom .35s ease-out both; }
        .sc-bounce { animation: sc-bounce 1.8s ease-in-out infinite; }
        .sc-scroll::-webkit-scrollbar { display: none; }
      `}</style>

      <SEOHelmet
        title={name ? `Our work — prepared for ${name} | Zurcher Septic` : 'Our Work | Septic Projects by Zurcher Septic'}
        description="Real septic system installations by Zurcher Septic across Southwest Florida — ATU and conventional systems, drain fields and replacements. See the projects, from the first dig to the final inspection."
        keywords="septic installation photos, ATU system installation, septic contractor Southwest Florida, Zurcher Septic projects"
        canonicalUrl="https://www.zurcherseptic.com/our-work"
        robots={code ? 'noindex, nofollow' : undefined}
      />

      {/* ── Barra superior ── */}
      <header className={`fixed top-0 inset-x-0 z-50 transition-all duration-300 ${scrolled ? 'bg-slate-950/85 backdrop-blur-xl border-b border-white/10 py-2' : 'py-4'}`}>
        <div className="max-w-7xl mx-auto px-4 md:px-8 flex items-center justify-between gap-3">
          <Link to="/" className="flex items-center gap-3 min-w-0">
            <img src={logo} alt="Zurcher Septic" className="h-10 w-10 md:h-11 md:w-11 rounded-xl shadow-lg" />
            <div className="leading-tight">
              <div className="font-extrabold tracking-tight text-lg">Zurcher Septic</div>
              <div className="text-[11px] uppercase tracking-[0.2em] text-cyan-300/90 hidden sm:block">Our work</div>
            </div>
          </Link>
          <div className="flex items-center gap-2">
            <a href={`tel:${PHONE_TEL}`} className="hidden sm:inline-flex items-center gap-2 px-4 py-2 rounded-full border border-white/25 hover:bg-white/10 text-sm font-semibold transition">
              <FaPhoneAlt className="text-cyan-300" /> {PHONE_DISPLAY}
            </a>
            <button onClick={() => setQuoteOpen(true)} className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-gradient-to-r from-cyan-400 to-blue-500 text-slate-950 text-sm font-bold shadow-lg shadow-cyan-500/30 hover:brightness-110 transition">
              Free quote
            </button>
          </div>
        </div>
      </header>

      {/* ── Portada ── */}
      <section className="relative min-h-[min(100svh,1000px)] flex items-end overflow-hidden">
        <div className="absolute inset-0">
          {backgroundVideo ? (
            <video src={backgroundVideo.large} poster={backgroundVideo.thumb} autoPlay muted loop playsInline
              className="w-full h-full object-cover sc-kenburns"
              onError={(e) => { if (e.currentTarget.src !== backgroundVideo.url) e.currentTarget.src = backgroundVideo.url; }} />
          ) : (
            <img src={heroImage || heroFallback} alt="" className="w-full h-full object-cover sc-kenburns" />
          )}
          <div className="absolute inset-0 bg-gradient-to-t from-slate-950 via-slate-950/60 to-slate-950/30" />
          <div className="absolute inset-0 bg-gradient-to-r from-slate-950/80 via-slate-950/30 to-transparent" />
        </div>

        <div className="relative w-full max-w-7xl mx-auto px-4 md:px-8 pb-16 md:pb-24 pt-28">
          <div className={`grid gap-10 items-end ${portraitVideo ? 'lg:grid-cols-[1fr_auto]' : 'lg:grid-cols-[1fr_380px]'}`}>
            <Reveal>
              {name && (
                <div className="inline-flex items-center gap-2 mb-5 px-4 py-1.5 rounded-full bg-white/10 border border-white/20 backdrop-blur-md text-sm">
                  <span className="w-2 h-2 rounded-full bg-cyan-300 animate-pulse" />
                  Prepared for <strong className="font-semibold">{name}</strong>
                </div>
              )}
              <h1 className="text-4xl sm:text-5xl md:text-7xl font-extrabold tracking-tight leading-[1.02]">
                {first ? <>{first}, see the work<br className="hidden md:block" /> behind our name.</> : <>Septic systems<br />built to last.</>}
              </h1>
              <p className="mt-5 text-lg md:text-xl text-slate-200 max-w-2xl">
                Real projects our crew has installed across Southwest Florida — from the first dig to the final inspection.
              </p>
              <div className="mt-8 flex flex-wrap gap-3">
                <button onClick={() => scrollTo('projects')} className="inline-flex items-center gap-2 px-6 py-3.5 rounded-full bg-white text-slate-950 font-bold hover:bg-cyan-100 transition shadow-xl">
                  See our projects <FaArrowRight />
                </button>
                <button onClick={() => setQuoteOpen(true)} className="inline-flex items-center gap-2 px-6 py-3.5 rounded-full border border-white/40 hover:bg-white/10 font-semibold transition backdrop-blur">
                  Get a free quote
                </button>
              </div>
              {!loading && (
                // Números de la empresa (no la cantidad de proyectos cargados en el portafolio)
                <div className="mt-10 flex flex-wrap gap-x-7 gap-y-4">
                  {data.stats?.systemsInstalled >= 10 && (
                    <Stat value={`${data.stats.systemsInstalled}+`} label="Systems installed" />
                  )}
                  <Stat value="FL" label="Licensed & insured" />
                  <Stat value="SWFL" label="Local crew" />
                  <Stat value="A–Z" label="Permits to final inspection" />
                </div>
              )}
              {portraitVideo && link?.message && <div className="mt-8 max-w-xl"><MessageCard link={link} /></div>}
            </Reveal>

            {portraitVideo ? (
              <Reveal delay={250} className="hidden lg:block">
                <button onClick={() => openMedia([portraitVideo], 0)}
                  className="group relative block w-[290px] xl:w-[320px] aspect-[9/16] max-h-[72vh] rounded-[2.5rem] overflow-hidden border-[6px] border-white/15 shadow-2xl shadow-black/60 bg-slate-900 rotate-2 hover:rotate-0 transition-transform duration-500">
                  <video src={portraitVideo.large} poster={portraitVideo.thumb} autoPlay muted loop playsInline
                    className="w-full h-full object-cover"
                    onError={(e) => { if (e.currentTarget.src !== portraitVideo.url) e.currentTarget.src = portraitVideo.url; }} />
                  <span className="absolute bottom-4 left-1/2 -translate-x-1/2 inline-flex items-center gap-2 text-xs font-semibold bg-black/50 backdrop-blur px-3 py-1.5 rounded-full opacity-0 group-hover:opacity-100 transition">
                    <FaPlay /> Watch with sound
                  </span>
                </button>
              </Reveal>
            ) : link?.message && (
              <Reveal delay={250}><MessageCard link={link} /></Reveal>
            )}
          </div>
        </div>

        <button onClick={() => scrollTo('projects')} aria-label="Scroll down"
          className="absolute bottom-5 left-1/2 -translate-x-1/2 text-white/70 hover:text-white sc-bounce hidden md:block">
          <FaChevronDown size={22} />
        </button>
      </section>

      {/* ── Filtro por tipo de trabajo ── */}
      {categories.length > 1 && (
        <div className={`sticky z-40 bg-slate-950/85 backdrop-blur-xl border-y border-white/10 ${scrolled ? 'top-[57px] md:top-[61px]' : 'top-0'}`}>
          <div className="max-w-7xl mx-auto px-4 md:px-8 py-3 flex gap-2 overflow-x-auto sc-scroll">
            {[{ key: 'all', label: 'All work' }, ...categories].map(c => (
              <button key={c.key} onClick={() => setCat(c.key)}
                className={`shrink-0 px-4 py-2 rounded-full text-sm font-semibold transition ${cat === c.key ? 'bg-white text-slate-950 shadow' : 'bg-white/5 text-slate-300 hover:bg-white/10 border border-white/10'}`}>
                {c.label}
              </button>
            ))}
          </div>
        </div>
      )}

      {loading && (
        <div className="max-w-7xl mx-auto px-4 md:px-8 py-20 grid md:grid-cols-3 gap-5">
          {[0, 1, 2, 3, 4, 5].map(i => <div key={i} className="h-72 rounded-3xl bg-white/5 animate-pulse" />)}
        </div>
      )}

      {error && !loading && (
        <div className="max-w-xl mx-auto px-6 py-24 text-center">
          <p className="text-xl font-semibold">We couldn&apos;t load our projects right now.</p>
          <p className="text-slate-400 mt-2">Please try again in a minute, or call us at <a className="text-cyan-300 underline" href={`tel:${PHONE_TEL}`}>{PHONE_DISPLAY}</a>.</p>
        </div>
      )}

      {/* ── Proyectos ── */}
      {!loading && shownProjects.length > 0 && (
        <section id="projects" className="max-w-7xl mx-auto px-4 md:px-8 pt-20 md:pt-28 scroll-mt-32">
          <Reveal>
            <SectionTitle kicker="Projects" title="Recent installations" text="Tap a project to see it step by step — the site before we started, the excavation, the system going in and the finished job." />
          </Reveal>
          <div className="mt-10 grid md:grid-cols-2 lg:grid-cols-3 gap-5 auto-rows-fr">
            {shownProjects.map((p, i) => {
              // El primero va grande solo si la grilla queda completa (sin huecos)
              const big = i === 0 && shownProjects.length >= 3 && shownProjects.length % 3 === 0;
              return (
                <Reveal key={p.id} delay={Math.min(i, 5) * 80} className={big ? 'lg:col-span-2 lg:row-span-2' : ''}>
                  <ProjectCard project={p} big={big} onOpen={() => openProject(p)} />
                </Reveal>
              );
            })}
          </div>
        </section>
      )}
      {!loading && !error && shownProjects.length === 0 && <div id="projects" className="scroll-mt-32" />}

      {/* ── Servicios ── */}
      {!loading && services.length > 0 && (
        <section id="services" className="max-w-7xl mx-auto px-4 md:px-8 pt-24 md:pt-32 scroll-mt-32">
          <Reveal>
            <SectionTitle kicker="Services" title="Everything your system needs"
              text="From new installations to maintenance, repairs, pumps and water filtration — one local team for all of it." />
          </Reveal>
          <div className="mt-10 grid grid-cols-2 lg:grid-cols-4 gap-3 md:gap-5">
            {services.map((s, i) => (
              <Reveal key={s.key} delay={(i % 4) * 80}>
                <ServiceCard service={s} onOpen={() => openMedia(s.media, 0)} onQuote={() => setQuoteOpen(true)} />
              </Reveal>
            ))}
          </div>
        </section>
      )}

      {/* ── Antes y después ── */}
      {!loading && comparison && (
        <section className="max-w-7xl mx-auto px-4 md:px-8 pt-24 md:pt-32">
          <Reveal>
            <SectionTitle kicker="Before & after" title="See the difference" text="Drag the slider to compare the property before we started and after the job was done." />
          </Reveal>
          <Reveal delay={150} className="mt-10">
            <BeforeAfter before={comparison.before} after={comparison.after} />
            <button onClick={() => openProject(comparison.project)} className="mt-4 inline-flex items-center gap-2 text-sm text-slate-300 hover:text-white">
              <FaExpand className="text-cyan-300" /> {comparison.project.title}{comparison.project.city ? ` · ${comparison.project.city}, FL` : ''}
            </button>
          </Reveal>
        </section>
      )}

      {/* ── Videos ── */}
      {!loading && shownVideos.length > 0 && (
        <section className="pt-24 md:pt-32">
          <div className="max-w-7xl mx-auto px-4 md:px-8">
            <Reveal>
              <SectionTitle kicker="Videos" title="Watch us work" text="Our crew and equipment on real job sites." />
            </Reveal>
          </div>
          <div className="mt-10 flex gap-5 overflow-x-auto snap-x snap-mandatory sc-scroll px-4 md:px-8 max-w-7xl mx-auto pb-2">
            {shownVideos.map((v, i) => <VideoCard key={v.url} item={v} onOpen={() => openMedia(shownVideos, i)} />)}
          </div>
        </section>
      )}

      {/* ── Más fotos de la galería ── */}
      {!loading && shownPhotos.length > 0 && (
        <section className="max-w-7xl mx-auto px-4 md:px-8 pt-24 md:pt-32">
          <Reveal>
            <SectionTitle kicker="Gallery" title="More from the field" />
          </Reveal>
          <div className="mt-10 columns-2 md:columns-3 lg:columns-4 gap-4 [&>*]:mb-4">
            {shownPhotos.map((ph, i) => (
              <button key={ph.url} onClick={() => openMedia(shownPhotos, i)} className="group relative block w-full rounded-2xl overflow-hidden break-inside-avoid">
                <img src={ph.thumb} alt={ph.title || 'Septic installation'} loading="lazy" className="w-full h-auto transition-transform duration-700 group-hover:scale-105" />
                {ph.title && (
                  <div className="absolute inset-x-0 bottom-0 p-3 bg-gradient-to-t from-black/80 to-transparent text-left text-sm font-medium opacity-0 group-hover:opacity-100 transition">
                    {ph.title}
                  </div>
                )}
              </button>
            ))}
          </div>
        </section>
      )}

      {/* ── Portal del cliente (demo) ── */}
      <section className="max-w-7xl mx-auto px-4 md:px-8 pt-24 md:pt-32">
        <div className="grid lg:grid-cols-2 gap-10 lg:gap-16 items-center">
          <Reveal>
            <SectionTitle kicker="Client portal" title="Follow your project in real time"
              text="Every client gets a private online portal. Check where your project stands, see photos from the job site and keep your documents in one place — anytime, from your phone." />
            <ul className="mt-6 space-y-3">
              {['Project status at every step', 'Photos from each stage of the job', 'Permits, documents and receipts', 'Sign forms online'].map(t => (
                <li key={t} className="flex items-center gap-3 text-slate-200">
                  <span className="w-6 h-6 rounded-full bg-cyan-400/15 text-cyan-300 flex items-center justify-center shrink-0"><FaCheck className="text-xs" /></span>
                  {t}
                </li>
              ))}
            </ul>
            <a href={DEMO_PORTAL_PATH} target="_blank" rel="noreferrer"
              className="mt-8 inline-flex items-center gap-2 px-6 py-3.5 rounded-full bg-gradient-to-r from-cyan-400 to-blue-500 text-slate-950 font-bold shadow-lg shadow-cyan-500/30 hover:brightness-110 transition">
              Try the demo portal <FaExternalLinkAlt className="text-sm" />
            </a>
          </Reveal>

          <Reveal delay={150}>
            {/* Vista ilustrativa del portal */}
            <a href={DEMO_PORTAL_PATH} target="_blank" rel="noreferrer" className="group block relative mx-auto max-w-md">
              <div className="absolute -inset-6 bg-gradient-to-br from-cyan-500/20 to-blue-600/20 blur-3xl rounded-full" />
              <div className="relative rounded-[2rem] bg-white text-slate-800 shadow-2xl overflow-hidden group-hover:-translate-y-1 transition-transform duration-500">
                <div className="bg-gradient-to-r from-slate-800 to-blue-700 text-white px-6 py-5">
                  <div className="text-xs uppercase tracking-wider text-blue-100">My project</div>
                  <div className="font-bold text-lg mt-0.5">New septic system</div>
                  <div className="mt-3 h-2 rounded-full bg-white/20 overflow-hidden"><div className="h-full w-3/4 rounded-full bg-cyan-300" /></div>
                  <div className="text-xs text-blue-100 mt-1.5">75% complete</div>
                </div>
                <ol className="px-6 py-5 space-y-4">
                  {[
                    ['Permit approved', 'done'],
                    ['System installed', 'done'],
                    ['Inspection', 'current'],
                    ['Final cover & cleanup', 'next'],
                  ].map(([label, state]) => (
                    <li key={label} className="flex items-center gap-3">
                      <span className={`w-7 h-7 rounded-full flex items-center justify-center text-xs shrink-0 ${state === 'done' ? 'bg-emerald-500 text-white' : state === 'current' ? 'bg-blue-600 text-white ring-4 ring-blue-100' : 'bg-slate-100 text-slate-400'}`}>
                        {state === 'done' ? <FaCheck /> : state === 'current' ? <span className="w-2 h-2 rounded-full bg-white animate-pulse" /> : ''}
                      </span>
                      <span className={`text-sm ${state === 'next' ? 'text-slate-400' : 'font-semibold'}`}>{label}</span>
                      {state === 'current' && <span className="ml-auto text-[11px] font-semibold text-blue-600 bg-blue-50 px-2 py-0.5 rounded-full">In progress</span>}
                    </li>
                  ))}
                </ol>
                <div className="px-6 pb-5 grid grid-cols-3 gap-2">
                  {(projects[0]?.photos || []).slice(0, 3).map(ph => (
                    <img key={ph.url} src={ph.thumb} alt="" loading="lazy" className="aspect-square w-full object-cover rounded-xl" />
                  ))}
                </div>
                <div className="border-t border-slate-100 px-6 py-3 text-xs text-slate-500 flex items-center justify-between">
                  <span>Sample portal · demo data</span>
                  <span className="text-blue-600 font-semibold group-hover:underline">Open demo →</span>
                </div>
              </div>
            </a>
          </Reveal>
        </div>
      </section>

      {/* ── Por qué nosotros ── */}
      <section className="max-w-7xl mx-auto px-4 md:px-8 pt-24 md:pt-32">
        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {TRUST.map((t, i) => (
            <Reveal key={t.title} delay={i * 90}>
              <div className="h-full rounded-3xl bg-white/[0.04] border border-white/10 p-6 hover:bg-white/[0.07] transition">
                <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-cyan-400 to-blue-600 flex items-center justify-center text-slate-950 text-xl shadow-lg shadow-cyan-500/20">
                  <t.icon />
                </div>
                <div className="mt-4 font-bold text-lg">{t.title}</div>
                <div className="mt-1 text-slate-400 text-sm">{t.text}</div>
              </div>
            </Reveal>
          ))}
        </div>
      </section>

      {/* ── Llamado final ── */}
      <section className="max-w-7xl mx-auto px-4 md:px-8 py-24 md:py-32">
        <Reveal>
          <div className="relative overflow-hidden rounded-[2rem] bg-gradient-to-br from-blue-600 via-cyan-600 to-teal-500 p-8 md:p-14 shadow-2xl shadow-cyan-900/40">
            <div className="absolute -right-20 -top-20 w-80 h-80 rounded-full bg-white/10 blur-2xl" />
            <div className="absolute -left-10 -bottom-24 w-72 h-72 rounded-full bg-slate-950/20 blur-2xl" />
            <div className="relative grid md:grid-cols-[1fr_auto] gap-8 items-center">
              <div>
                <h2 className="text-3xl md:text-5xl font-extrabold tracking-tight leading-tight">
                  {first ? `${first}, ready to start your project?` : 'Ready to start your project?'}
                </h2>
                <p className="mt-3 text-lg text-white/85 max-w-xl">
                  Tell us about your property and we&apos;ll get back to you with a free quote.
                </p>
              </div>
              <div className="flex flex-col sm:flex-row md:flex-col gap-3">
                <a href={`tel:${PHONE_TEL}`} className="inline-flex items-center justify-center gap-2 px-7 py-4 rounded-full bg-white text-slate-950 font-bold shadow-xl hover:scale-[1.03] transition">
                  <FaPhoneAlt /> Call {PHONE_DISPLAY}
                </a>
                <button onClick={() => setQuoteOpen(true)} className="inline-flex items-center justify-center gap-2 px-7 py-4 rounded-full bg-slate-950/25 border border-white/40 font-bold hover:bg-slate-950/40 transition">
                  Request a free quote <FaArrowRight />
                </button>
              </div>
            </div>
          </div>
        </Reveal>
      </section>

      <footer className="border-t border-white/10 pb-24 md:pb-8">
        <div className="max-w-7xl mx-auto px-4 md:px-8 py-6 flex flex-col md:flex-row gap-2 items-center justify-between text-sm text-slate-500">
          <span>© {new Date().getFullYear()} Zurcher Septic · Southwest Florida</span>
          <Link to="/" className="hover:text-slate-300">www.zurcherseptic.com</Link>
        </div>
      </footer>

      {/* ── Botones fijos en el celular ── */}
      <div className="md:hidden fixed bottom-0 inset-x-0 z-50 bg-slate-950/90 backdrop-blur-xl border-t border-white/10 px-3 py-2.5 grid grid-cols-3 gap-2" style={{ paddingBottom: 'max(0.625rem, env(safe-area-inset-bottom))' }}>
        <a href={`tel:${PHONE_TEL}`} className="flex flex-col items-center gap-0.5 py-1.5 rounded-xl bg-white/5 text-xs font-semibold"><FaPhoneAlt className="text-cyan-300" />Call</a>
        <a href={`sms:${PHONE_TEL}`} className="flex flex-col items-center gap-0.5 py-1.5 rounded-xl bg-white/5 text-xs font-semibold"><FaSms className="text-cyan-300 text-base" />Text</a>
        <button onClick={() => setQuoteOpen(true)} className="flex flex-col items-center justify-center py-1.5 rounded-xl bg-gradient-to-r from-cyan-400 to-blue-500 text-slate-950 text-xs font-bold">Free quote</button>
      </div>

      {viewer && (
        <Lightbox slides={viewer.slides} index={viewer.index} onClose={() => setViewer(null)}
          onIndex={(i) => setViewer(v => ({ ...v, index: i }))} />
      )}
      <ScheduleQuoteModal isOpen={quoteOpen} onClose={() => setQuoteOpen(false)} />
    </div>
  );
}

function MessageCard({ link }) {
  return (
    <div className="relative rounded-3xl bg-white/10 border border-white/20 backdrop-blur-xl p-6 shadow-2xl">
      <FaQuoteLeft className="text-cyan-300/80 text-2xl mb-3" />
      <p className="text-slate-100 leading-relaxed whitespace-pre-line">{link.message}</p>
      {link.senderName && (
        <div className="mt-4 pt-4 border-t border-white/15 flex items-center gap-3">
          <img src={logo} alt="" className="w-9 h-9 rounded-full" />
          <div className="text-sm leading-tight">
            <div className="font-semibold">{link.senderName}</div>
            <div className="text-slate-300">Zurcher Septic</div>
          </div>
        </div>
      )}
    </div>
  );
}

function Stat({ value, label }) {
  return (
    <div>
      <div className="text-3xl md:text-4xl font-extrabold bg-gradient-to-r from-white to-cyan-200 bg-clip-text text-transparent">{value}</div>
      <div className="text-xs uppercase tracking-wider text-slate-300 mt-1">{label}</div>
    </div>
  );
}

function SectionTitle({ kicker, title, text }) {
  return (
    <div className="max-w-3xl">
      <div className="text-xs font-bold uppercase tracking-[0.25em] text-cyan-300">{kicker}</div>
      <h2 className="mt-3 text-3xl md:text-5xl font-extrabold tracking-tight">{title}</h2>
      {text && <p className="mt-4 text-lg text-slate-400">{text}</p>}
    </div>
  );
}
