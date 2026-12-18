import type { BuildId, SkillId } from '../game/types';

interface IconProps {
  className?: string;
}

export function BuildIcon({ id, className = 'w-5 h-5' }: { id: BuildId; className?: string }) {
  switch (id) {
    case 'power':
      return (
        <svg className={className} viewBox="0 0 24 24" fill="none" aria-hidden="true">
          {/* Round polar bear ears */}
          <circle cx="6.2" cy="6.4" r="3.1" fill="#f8fafc" stroke="#38bdf8" strokeWidth="1.5" />
          <circle cx="6.2" cy="6.4" r="1.4" fill="#bae6fd" />
          <circle cx="17.8" cy="6.4" r="3.1" fill="#f8fafc" stroke="#38bdf8" strokeWidth="1.5" />
          <circle cx="17.8" cy="6.4" r="1.4" fill="#bae6fd" />
          {/* Chubby snow-white head */}
          <ellipse cx="12" cy="13.2" rx="8.4" ry="7.4" fill="#f8fafc" stroke="#38bdf8" strokeWidth="1.6" />
          {/* Orange winter goggles on forehead */}
          <path d="M4.5 9.2H19.5" stroke="#fb923c" strokeWidth="1.8" strokeLinecap="round" />
          <rect x="6.2" y="7.1" width="4.8" height="3.4" rx="1.5" fill="#7dd3fc" stroke="#fb923c" strokeWidth="1.4" />
          <rect x="13" y="7.1" width="4.8" height="3.4" rx="1.5" fill="#7dd3fc" stroke="#fb923c" strokeWidth="1.4" />
          {/* Cute dark eyes */}
          <circle cx="8.7" cy="13.2" r="1.15" fill="#0f172a" />
          <circle cx="15.3" cy="13.2" r="1.15" fill="#0f172a" />
          {/* Soft icy snout + black nose */}
          <ellipse cx="12" cy="16" rx="3.3" ry="2.3" fill="#e0f2fe" />
          <ellipse cx="12" cy="15.1" rx="1.6" ry="1.15" fill="#0f172a" />
          {/* Orange winter scarf accent at bottom */}
          <path d="M6.4 19.6C8.2 21.1 15.8 21.1 17.6 19.6" stroke="#fb923c" strokeWidth="2.4" strokeLinecap="round" />
        </svg>
      );
    case 'trick':
      return (
        <svg className={className} viewBox="0 0 24 24" fill="none" aria-hidden="true">
          {/* Perky pointed fox ears */}
          <path d="M5.2 11.4L4.2 3.2L10.4 7.6Z" fill="#f59e0b" stroke="#22d3ee" strokeWidth="1.35" strokeLinejoin="round" />
          <path d="M5.8 9.2L5.3 5.2L8.7 7.7Z" fill="#fb7185" />
          <path d="M18.8 11.4L19.8 3.2L13.6 7.6Z" fill="#f59e0b" stroke="#22d3ee" strokeWidth="1.35" strokeLinejoin="round" />
          <path d="M18.2 9.2L18.7 5.2L15.3 7.7Z" fill="#fb7185" />
          {/* Rounded golden-amber fox head */}
          <path d="M4.2 12.6C4.2 8.4 7.7 6.2 12 6.2C16.3 6.2 19.8 8.4 19.8 12.6C19.8 16.4 15.8 19.3 12 19.8C8.2 19.3 4.2 16.4 4.2 12.6Z" fill="#f59e0b" stroke="#22d3ee" strokeWidth="1.45" strokeLinejoin="round" />
          {/* Cream-white cheek fur & chin */}
          <path d="M4.8 13.4C6.8 12.6 9.5 14.3 12 15.5C14.5 14.3 17.2 12.6 19.2 13.4C18.6 16.8 15.3 19.1 12 19.5C8.7 19.1 5.4 16.8 4.8 13.4Z" fill="#fffbeb" />
          {/* Vermilion forehead kitsune mark */}
          <path d="M12 7.5L13.2 9.1L12 10.7L10.8 9.1Z" fill="#fb7185" />
          {/* Cool intelligent eyes with cyan glint */}
          <ellipse cx="8.6" cy="12.2" rx="1.5" ry="1.35" fill="#0f172a" />
          <ellipse cx="15.4" cy="12.2" rx="1.5" ry="1.35" fill="#0f172a" />
          <circle cx="8.2" cy="11.7" r="0.52" fill="#22d3ee" />
          <circle cx="15.0" cy="11.7" r="0.52" fill="#22d3ee" />
          {/* Tiny dark nose */}
          <path d="M10.9 15.1H13.1L12 16.4Z" fill="#0f172a" />
          {/* Cyan Japanese collar scarf */}
          <path d="M6.4 19.5C8.4 21.1 15.6 21.1 17.6 19.5" stroke="#22d3ee" strokeWidth="2.3" strokeLinecap="round" />
          <circle cx="12" cy="20.4" r="1.25" fill="#facc15" />
        </svg>
      );
    case 'rush':
      return (
        <svg className={className} viewBox="0 0 24 24" fill="none" aria-hidden="true">
          {/* Cute rounded white snake head */}
          <ellipse cx="12" cy="11.8" rx="8.4" ry="7.4" fill="#f8fafc" stroke="#10b981" strokeWidth="1.7" />
          {/* Pale mint-green forehead & cheek scale diamonds */}
          <path d="M12 5.6L13.7 7.6L12 9.6L10.3 7.6Z" fill="#6ee7b7" />
          <path d="M6.2 13.4L7.6 14.6L6.2 15.8L4.8 14.6Z" fill="#6ee7b7" />
          <path d="M17.8 13.4L19.2 14.6L17.8 15.8L16.4 14.6Z" fill="#6ee7b7" />
          {/* Energetic bright eyes with white catchlight */}
          <circle cx="8.7" cy="11.4" r="1.65" fill="#0f172a" />
          <circle cx="15.3" cy="11.4" r="1.65" fill="#0f172a" />
          <circle cx="8.1" cy="10.8" r="0.6" fill="#ffffff" />
          <circle cx="14.7" cy="10.8" r="0.6" fill="#ffffff" />
          {/* Cute smile & tiny red forked tongue */}
          <path d="M9.4 15.2Q12 16.6 14.6 15.2" stroke="#334155" strokeWidth="1.25" strokeLinecap="round" />
          <path d="M12 16V19.4M12 19L10.8 20.5M12 19L13.2 20.5" stroke="#fb7185" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
    case 'disrupt':
      return (
        <svg className={className} viewBox="0 0 24 24" fill="none" aria-hidden="true">
          {/* Rounded gorilla ears */}
          <circle cx="4.6" cy="11.2" r="2.3" fill="#334155" stroke="#a855f7" strokeWidth="1.2" />
          <circle cx="19.4" cy="11.2" r="2.3" fill="#334155" stroke="#a855f7" strokeWidth="1.2" />
          {/* Charcoal gorilla head with rounded crown */}
          <path d="M5.4 10.6C5.4 6.2 8.2 3.8 12 3.8C15.8 3.8 18.6 6.2 18.6 10.6C18.9 14.9 16.4 18.8 12 19.2C7.6 18.8 5.1 14.9 5.4 10.6Z" fill="#1e293b" stroke="#a855f7" strokeWidth="1.45" />
          {/* Lighter slate face & broad snout */}
          <ellipse cx="12" cy="13.4" rx="5.6" ry="4.4" fill="#475569" />
          <ellipse cx="12" cy="14.9" rx="4.1" ry="2.6" fill="#64748b" />
          {/* Calm intelligent eyes behind glasses */}
          <circle cx="8.9" cy="10.8" r="1.05" fill="#0f172a" />
          <circle cx="15.1" cy="10.8" r="1.05" fill="#0f172a" />
          {/* Round thin-frame intellectual glasses */}
          <circle cx="8.9" cy="10.8" r="2.65" fill="rgba(232,121,249,0.16)" stroke="#f8fafc" strokeWidth="1.25" />
          <circle cx="15.1" cy="10.8" r="2.65" fill="rgba(232,121,249,0.16)" stroke="#f8fafc" strokeWidth="1.25" />
          <path d="M11.55 10.8H12.45" stroke="#f8fafc" strokeWidth="1.25" strokeLinecap="round" />
          <path d="M7.6 9.6L8.6 9.1M13.8 9.6L14.8 9.1" stroke="#e879f9" strokeWidth="0.9" strokeLinecap="round" />
          {/* Nostrils & confident calm smile */}
          <circle cx="10.8" cy="14.3" r="0.65" fill="#1e293b" />
          <circle cx="13.2" cy="14.3" r="0.65" fill="#1e293b" />
          <path d="M10.1 16.3Q12 17.2 13.9 16.3" stroke="#1e293b" strokeWidth="1.1" strokeLinecap="round" />
          {/* White lab-coat collar & purple necktie */}
          <path d="M6.4 18.8L10.3 21.6L12 19.3L13.7 21.6L17.6 18.8" fill="#f8fafc" stroke="#cbd5e1" strokeWidth="0.8" strokeLinejoin="round" />
          <path d="M12 18.8L13.2 20.4L12 22.4L10.8 20.4Z" fill="#a855f7" stroke="#e879f9" strokeWidth="0.7" />
        </svg>
      );
  }
}

export function SkillIcon({ id, className = 'w-5 h-5' }: { id: SkillId; className?: string }) {
  switch (id) {
    case 'wide_blast':
      return (
        <svg className={className} viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <circle cx="12" cy="12" r="9" stroke="#fb923c" strokeWidth="1.7" strokeDasharray="3 2.5" />
          <circle cx="12" cy="12" r="5" fill="rgba(249,115,22,0.3)" stroke="#fde047" strokeWidth="1.9" />
          <path d="M12 1.5V4M12 20V22.5M1.5 12H4M20 12H22.5" stroke="#fed7aa" strokeWidth="2" strokeLinecap="round" />
        </svg>
      );
    case 'ignition':
      return (
        <svg className={className} viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <path d="M5 17C8 10 13 7 18.5 5.5" stroke="#fb923c" strokeWidth="2.2" strokeLinecap="round" strokeDasharray="2.5 2.5" />
          <circle cx="6" cy="17.5" r="3" fill="#f97316" stroke="#fef08a" strokeWidth="1.4" />
          <path d="M18.5 3L20 6.5L23 8L19.5 9.5L18.5 13L17 9.5L14 8L17 6.5L18.5 3Z" fill="#fde047" />
        </svg>
      );
    case 'hunter':
      return (
        <svg className={className} viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <circle cx="12" cy="12" r="7.5" stroke="#fb923c" strokeWidth="1.9" />
          <rect x="9.2" y="9.2" width="5.6" height="5.6" rx="1" fill="rgba(244,63,94,0.35)" stroke="#fb7185" strokeWidth="1.6" />
          <path d="M12 2V6M12 18V22M2 12H6M18 12H22" stroke="#fde047" strokeWidth="2" strokeLinecap="round" />
        </svg>
      );
    case 'pierce_one':
      return (
        <svg className={className} viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <path d="M4 20L19 5" stroke="#fb923c" strokeWidth="2.6" strokeLinecap="round" />
          <path d="M12 5H19V12" stroke="#fde047" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
          <circle cx="19" cy="5" r="2" fill="#fef08a" />
          <path d="M6 12L12 18" stroke="#fed7aa" strokeWidth="1.8" strokeLinecap="round" />
        </svg>
      );
    case 'heavy_impact':
      return (
        <svg className={className} viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <path d="M4 3.5V20.5" stroke="#fdba74" strokeWidth="3" strokeLinecap="round" />
          <path d="M8.5 8.5C11 10 11 14 8.5 15.5" stroke="#fde047" strokeWidth="2.2" strokeLinecap="round" />
          <path d="M12.5 5.5C16.5 8.5 16.5 15.5 12.5 18.5" stroke="#fb923c" strokeWidth="2.1" strokeLinecap="round" />
          <circle cx="7" cy="12" r="2.2" fill="#f97316" />
        </svg>
      );
    case 'pierce_normal':
      return (
        <svg className={className} viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <rect x="7" y="7" width="10" height="10" rx="2" fill="rgba(148,163,184,0.28)" stroke="#94a3b8" strokeWidth="1.8" />
          <path d="M3 21L21 3" stroke="#c084fc" strokeWidth="2.4" strokeLinecap="round" />
          <path d="M15.5 3H21V8.5" stroke="#e9d5ff" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
    case 'pierce_self_sp':
      return (
        <svg className={className} viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <rect x="7" y="7" width="10" height="10" rx="2" fill="rgba(34,211,238,0.28)" stroke="#22d3ee" strokeWidth="1.8" />
          <path d="M3 21L21 3" stroke="#67e8f9" strokeWidth="2.4" strokeLinecap="round" />
          <path d="M15.5 3H21V8.5" stroke="#e0f2fe" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
    case 'pierce_opp_sp':
      return (
        <svg className={className} viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <rect x="7" y="7" width="10" height="10" rx="2" fill="rgba(251,113,133,0.3)" stroke="#fb7185" strokeWidth="1.8" />
          <path d="M3 21L21 3" stroke="#f472b6" strokeWidth="2.4" strokeLinecap="round" />
          <path d="M15.5 3H21V8.5" stroke="#fde047" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
    case 'mark_boost':
      return (
        <svg className={className} viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <path d="M12 2.5L21.5 12L12 21.5L2.5 12L12 2.5Z" fill="rgba(192,132,252,0.25)" stroke="#c084fc" strokeWidth="2" strokeLinejoin="round" />
          <path d="M12 7L17 12L12 17L7 12L12 7Z" fill="#e879f9" stroke="#fef08a" strokeWidth="1.3" />
        </svg>
      );
    case 'mark_detonate':
      return (
        <svg className={className} viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <path d="M12 4.5L18.5 12L12 19.5L5.5 12L12 4.5Z" fill="rgba(232,121,249,0.28)" stroke="#e879f9" strokeWidth="1.8" />
          <path d="M12 1.5V4M12 20V22.5M1.5 12H4M20 12H22.5M4.8 4.8L6.8 6.8M17.2 17.2L19.2 19.2M19.2 4.8L17.2 6.8M6.8 17.2L4.8 19.2" stroke="#fde047" strokeWidth="1.9" strokeLinecap="round" />
        </svg>
      );
    case 'drill_boost':
      return (
        <svg className={className} viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <path d="M19.5 4.5L13 18.5L5.5 11L19.5 4.5Z" fill="rgba(250,204,21,0.28)" stroke="#facc15" strokeWidth="1.9" strokeLinejoin="round" />
          <path d="M10.5 9L15 13.5M14 7L17 10" stroke="#fef08a" strokeWidth="1.9" strokeLinecap="round" />
          <path d="M4 20L8.5 15.5" stroke="#fb923c" strokeWidth="2.2" strokeLinecap="round" />
        </svg>
      );
    case 'extra_shard':
      return (
        <svg className={className} viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <path d="M12 2.5L14.2 8.5L12 10.5L9.8 8.5L12 2.5Z" fill="#fde047" />
          <path d="M21.5 12L15.5 14.2L13.5 12L15.5 9.8L21.5 12Z" fill="#facc15" />
          <path d="M12 21.5L9.8 15.5L12 13.5L14.2 15.5L12 21.5Z" fill="#f59e0b" />
          <path d="M2.5 12L8.5 9.8L10.5 12L8.5 14.2L2.5 12Z" fill="#fef08a" />
          <circle cx="12" cy="12" r="2.1" fill="#ffffff" />
        </svg>
      );
    case 'wall_split':
      return (
        <svg className={className} viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <path d="M4 3.5V20.5" stroke="#fde047" strokeWidth="2.8" strokeLinecap="round" />
          <path d="M7.5 12L19 5.5M7.5 12L20 12M7.5 12L19 18.5" stroke="#facc15" strokeWidth="2" strokeLinecap="round" />
          <circle cx="7.5" cy="12" r="2.2" fill="#38bdf8" />
        </svg>
      );
    case 'rush_chase':
      return (
        <svg className={className} viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <path d="M4 18.5C6.5 11.5 10.5 8 16.5 7.5" stroke="#facc15" strokeWidth="2.1" strokeLinecap="round" strokeDasharray="3 2" />
          <circle cx="17.5" cy="7.5" r="3.6" fill="rgba(251,113,133,0.3)" stroke="#fb7185" strokeWidth="1.8" />
          <circle cx="17.5" cy="7.5" r="1.4" fill="#fef08a" />
          <circle cx="4.5" cy="18.5" r="2" fill="#fde047" />
        </svg>
      );
    case 'tempo_drive':
      return (
        <svg className={className} viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <path d="M4 17.5L10 12L4 6.5" stroke="#facc15" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M11 17.5L17 12L11 6.5" stroke="#fef08a" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M20 5.5V18.5" stroke="#22d3ee" strokeWidth="2.4" strokeLinecap="round" />
        </svg>
      );
    case 'paint_limit':
      return (
        <svg className={className} viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <path d="M12 3C12 3 6.5 10 6.5 14.2C6.5 17.4 9 20 12 20C15 20 17.5 17.4 17.5 14.2C17.5 10 12 3 12 3Z" fill="rgba(217,70,239,0.3)" stroke="#e879f9" strokeWidth="2" strokeLinejoin="round" />
          <circle cx="19" cy="6.5" r="2" fill="#f0abfc" />
          <circle cx="5" cy="7.5" r="1.6" fill="#c084fc" />
        </svg>
      );
    case 'convert_blast':
      return (
        <svg className={className} viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <rect x="8.5" y="8.5" width="7" height="7" rx="1.5" fill="rgba(168,85,247,0.38)" stroke="#e879f9" strokeWidth="1.8" />
          <path d="M12 2V6M12 18V22M2 12H6M18 12H22" stroke="#f0abfc" strokeWidth="2.4" strokeLinecap="round" />
          <circle cx="12" cy="12" r="1.5" fill="#fde047" />
        </svg>
      );
    case 'paint_spread':
      return (
        <svg className={className} viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <circle cx="12" cy="12" r="3.4" fill="#d946ef" stroke="#f5d0fe" strokeWidth="1.4" />
          <circle cx="5.5" cy="6.5" r="2.3" fill="rgba(217,70,239,0.35)" stroke="#e879f9" strokeWidth="1.6" />
          <circle cx="18.5" cy="6.5" r="2.3" fill="rgba(217,70,239,0.35)" stroke="#e879f9" strokeWidth="1.6" />
          <circle cx="12" cy="19.5" r="2.3" fill="rgba(217,70,239,0.35)" stroke="#e879f9" strokeWidth="1.6" />
          <path d="M9.5 9.8L7.2 8M14.5 9.8L16.8 8M12 15.4V17.2" stroke="#f0abfc" strokeWidth="1.7" strokeLinecap="round" />
        </svg>
      );
    case 'sp_siphon':
      return (
        <svg className={className} viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <rect x="13.5" y="4" width="6.5" height="6.5" rx="1.4" fill="rgba(251,113,133,0.3)" stroke="#fb7185" strokeWidth="1.7" />
          <path d="M14 10.5L6.5 18" stroke="#e879f9" strokeWidth="2.4" strokeLinecap="round" />
          <path d="M6.5 12.5V18H12" stroke="#fde047" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
    case 'sabotage_debuff':
      return (
        <svg className={className} viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <path d="M12 3L20.5 18.5H3.5L12 3Z" fill="rgba(168,85,247,0.26)" stroke="#c084fc" strokeWidth="2" strokeLinejoin="round" />
          <path d="M12 9.5V14.5M9.5 12.5L12 15L14.5 12.5" stroke="#fb7185" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
    case 'first_strike':
      return (
        <svg className={className} viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <path d="M12 2.5L20 7V15L12 21.5L4 15V7L12 2.5Z" fill="rgba(56,189,248,0.18)" stroke="#38bdf8" strokeWidth="1.9" strokeLinejoin="round" />
          <path d="M13.5 6.5L9 12.5H13L10.5 17.5L16 11H12L13.5 6.5Z" fill="#fde047" />
        </svg>
      );
    case 'adversity':
      return (
        <svg className={className} viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <path d="M12 2C12 2 18 7.5 18 13.5C18 17.5 15.3 20.5 12 20.5C8.7 20.5 6 17.5 6 13.5C6 10.5 8 7.8 9 6.8C9 9 10.5 10 10.5 10C10.5 10 10 6 12 2Z" fill="#f43f5e" stroke="#fecdd3" strokeWidth="1.3" strokeLinejoin="round" />
        </svg>
      );
    case 'assist_laser':
      return (
        <svg className={className} viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <rect x="14.5" y="3.5" width="6" height="6" rx="1.2" fill="rgba(251,191,36,0.28)" stroke="#fde047" strokeWidth="1.6" />
          <path d="M3.5 20.5L15 9" stroke="#22d3ee" strokeWidth="2.4" strokeLinecap="round" />
          <path d="M3.5 20.5L15 9" stroke="#e0f2fe" strokeWidth="1" strokeLinecap="round" />
          <circle cx="17.5" cy="6.5" r="1.6" fill="#fef08a" />
        </svg>
      );
    case 'precision':
      return (
        <svg className={className} viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <path d="M3.5 20.5L9 6L19.5 11.5L14 19" stroke="#38bdf8" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" strokeDasharray="3 2" />
          <circle cx="9" cy="6" r="2.2" fill="#22d3ee" />
          <circle cx="19.5" cy="11.5" r="2.2" fill="#fde047" />
          <path d="M13 15.5L14 19L17.5 18" stroke="#a5f3fc" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
    case 'sp_boost':
      return (
        <svg className={className} viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <rect x="8.5" y="8.5" width="7" height="7" rx="1.5" fill="rgba(34,211,238,0.3)" stroke="#22d3ee" strokeWidth="1.8" />
          <path d="M12 2.5V6.5M12 17.5V21.5M2.5 12H6.5M17.5 12H21.5" stroke="#f472b6" strokeWidth="2.3" strokeLinecap="round" />
          <circle cx="12" cy="12" r="1.6" fill="#e0f2fe" />
        </svg>
      );
  }
}

export function VolumeIcon({ muted, className = 'w-4 h-4' }: IconProps & { muted: boolean }) {
  if (muted) {
    return (
      <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M11 5L6 9H2v6h4l5 4V5z" />
        <line x1="23" y1="9" x2="17" y2="15" />
        <line x1="17" y1="9" x2="23" y2="15" />
      </svg>
    );
  }
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M11 5L6 9H2v6h4l5 4V5z" />
      <path d="M15.54 8.46a5 5 0 0 1 0 7.07" />
      <path d="M19.07 4.93a10 10 0 0 1 0 14.14" />
    </svg>
  );
}
