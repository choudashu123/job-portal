"use client";

import type { AppInstance } from "@/lib/instance";
import { INSTANCE_COOKIE } from "@/lib/instance";

/**
 * Updates `<html data-instance="...">` and persists `jp_instance`
 * for Seeker / Employer mode continuity across refreshes.
 */
export function applyClientInstance(instance: AppInstance) {
  if (typeof document === "undefined") return;

  if (instance === "seeker" || instance === "employer") {
    document.cookie = `${INSTANCE_COOKIE}=${instance}; path=/; max-age=${60 * 60 * 24 * 30}; samesite=lax`;
  }

  const root = document.documentElement;
  if (root.dataset.instance === instance) return;
  root.dataset.instance = instance;
}

export function SeekerComicScene({
  pupilOffset = { x: 0, y: 0 },
  className = "w-40 h-40 sm:w-48 sm:h-48",
}: {
  pupilOffset?: { x: number; y: number };
  className?: string;
}) {
  return (
    <svg
      className={`${className} comic-bob select-none shrink-0 drop-shadow-[0_6px_0_rgba(11,18,32,0.45)]`}
      viewBox="0 0 220 220"
      fill="none"
      aria-hidden="true"
    >
      <polygon
        points="110,12 122,42 155,28 144,58 180,62 152,85 182,110 148,118 164,150 130,142 110,174 90,142 56,150 72,118 38,110 68,85 40,62 76,58 65,28 98,42"
        fill="#BAE6FD"
        fillOpacity="0.92"
        stroke="#0B1220"
        strokeWidth="2.5"
      />
      <g transform="rotate(-8 25 44)">
        <rect x="18" y="38" width="76" height="44" rx="10" fill="#FFFFFF" stroke="#0B1220" strokeWidth="3" />
        <circle cx="34" cy="54" r="8" fill="#0284C7" stroke="#0B1220" strokeWidth="2" />
        <path d="M30 54L33 57L38 51" stroke="#FFFFFF" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
        <rect x="48" y="49" width="36" height="6" rx="3" fill="#0B1220" />
        <rect x="28" y="67" width="54" height="5" rx="2.5" fill="#64748B" />
      </g>
      <g className="comic-zoom">
        <path d="M158 32L196 20L180 58L170 43L158 32Z" fill="#FDE047" stroke="#0B1220" strokeWidth="3" strokeLinejoin="round" />
        <path d="M150 58C144 64 136 68 128 70" stroke="#38BDF8" strokeWidth="4" strokeLinecap="round" strokeDasharray="5 5" />
      </g>
      <path d="M62 204C62 162 82 146 112 146C142 146 162 162 162 204" fill="#0284C7" stroke="#0B1220" strokeWidth="3.5" strokeLinecap="round" />
      <rect x="84" y="164" width="56" height="24" rx="8" fill="#FDE047" stroke="#0B1220" strokeWidth="2.5" />
      <text x="112" y="180" textAnchor="middle" fill="#0B1220" fontSize="12" fontWeight="900">
        ₹0 FEE
      </text>
      <circle cx="112" cy="108" r="34" fill="#FDBA74" stroke="#0B1220" strokeWidth="3.5" />
      <path d="M77 104C76 76 96 64 116 66C136 68 148 82 147 104C135 90 116 86 95 92C87 95 81 99 77 104Z" fill="#0F172A" stroke="#0B1220" strokeWidth="3" />
      <path d="M74 108C74 82 91 66 112 66C133 66 150 82 150 108" stroke="#38BDF8" strokeWidth="7" strokeLinecap="round" />
      <rect x="67" y="96" width="13" height="26" rx="6" fill="#38BDF8" stroke="#0B1220" strokeWidth="3" />
      <rect x="144" y="96" width="13" height="26" rx="6" fill="#38BDF8" stroke="#0B1220" strokeWidth="3" />
      <ellipse cx="99" cy="108" rx="6" ry="7" fill="#FFFFFF" stroke="#0B1220" strokeWidth="2" />
      <ellipse cx="125" cy="108" rx="6" ry="7" fill="#FFFFFF" stroke="#0B1220" strokeWidth="2" />
      <circle cx={100 + pupilOffset.x} cy={108 + pupilOffset.y} r="3.2" fill="#0B1220" />
      <circle cx={126 + pupilOffset.x} cy={108 + pupilOffset.y} r="3.2" fill="#0B1220" />
      <path d="M98 124C104 133 120 133 126 124Z" fill="#FFFFFF" stroke="#0B1220" strokeWidth="2.5" strokeLinejoin="round" />
    </svg>
  );
}

export function EmployerComicScene({
  pupilOffset = { x: 0, y: 0 },
  className = "w-40 h-40 sm:w-48 sm:h-48",
}: {
  pupilOffset?: { x: number; y: number };
  className?: string;
}) {
  return (
    <svg
      className={`${className} comic-bob select-none shrink-0 drop-shadow-[0_6px_0_rgba(11,18,32,0.45)]`}
      viewBox="0 0 220 220"
      fill="none"
      aria-hidden="true"
    >
      <polygon
        points="110,14 128,44 164,32 150,64 186,74 154,96 176,126 142,126 150,162 118,144 96,174 84,140 50,152 64,116 32,100 66,82 48,48 84,54 90,20"
        fill="#FBCFE8"
        fillOpacity="0.92"
        stroke="#0B1220"
        strokeWidth="2.5"
      />
      <g transform="rotate(10 156 38)" className="comic-zoom">
        <rect x="132" y="28" width="68" height="32" rx="8" fill="#FDE047" stroke="#0B1220" strokeWidth="3" />
        <text x="142" y="49" fill="#831843" fontSize="13" fontWeight="900">
          DNS OK
        </text>
      </g>
      <circle cx="46" cy="96" r="20" fill="#BAE6FD" stroke="#0B1220" strokeWidth="3.5" />
      <path d="M38 90C41 85 48 84 52 87" stroke="#FFFFFF" strokeWidth="3" strokeLinecap="round" />
      <line x1="32" y1="112" x2="18" y2="128" stroke="#FDE047" strokeWidth="7" strokeLinecap="round" />
      <path d="M60 204C60 162 80 146 112 146C144 146 164 162 164 204" fill="#831843" stroke="#0B1220" strokeWidth="3.5" strokeLinecap="round" />
      <path d="M100 147L112 184L124 147" fill="#FDE047" stroke="#0B1220" strokeWidth="2.5" />
      <circle cx="112" cy="108" r="34" fill="#FDBA74" stroke="#0B1220" strokeWidth="3.5" />
      <path d="M77 104C78 75 95 64 114 64C136 64 149 77 148 100C132 86 104 85 77 104Z" fill="#0F172A" stroke="#0B1220" strokeWidth="3" />
      <path d="M84 122C90 139 102 143 112 143C122 143 134 139 140 122C132 128 122 130 112 130C102 130 92 128 84 122Z" fill="#0F172A" stroke="#0B1220" strokeWidth="2.5" />
      <rect x="85" y="96" width="23" height="19" rx="5" fill="#FFFFFF" fillOpacity="0.72" stroke="#0B1220" strokeWidth="3" />
      <rect x="116" y="96" width="23" height="19" rx="5" fill="#FFFFFF" fillOpacity="0.72" stroke="#0B1220" strokeWidth="3" />
      <line x1="108" y1="105" x2="116" y2="105" stroke="#0B1220" strokeWidth="3" />
      <circle cx={96.5 + pupilOffset.x} cy={105.5 + pupilOffset.y} r="3" fill="#0B1220" />
      <circle cx={127.5 + pupilOffset.x} cy={105.5 + pupilOffset.y} r="3" fill="#0B1220" />
      <path d="M101 124C107 130 117 130 123 124" stroke="#FFFFFF" strokeWidth="2.8" strokeLinecap="round" />
    </svg>
  );
}
