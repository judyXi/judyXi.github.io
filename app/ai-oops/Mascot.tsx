// 頭上長草的火柴人，這裡演 AI 員工。結果卡和頁面共用，所以只用 SVG，不靠外部圖片。

export type Pose = "wave" | "thumb" | "oldfile" | "button" | "poem" | "juggle";
export type Mood = "smile" | "proud" | "blank";

const INK = "#1B1B19";
const LEAF = "#6CC21E";
const LEAF_LIGHT = "#A5E15A";
const TEAL = "#0E9C9C";
const CORAL = "#F0654A";

function Sprout() {
  return (
    <g strokeLinejoin="round" strokeLinecap="round">
      <path d="M113 46c1-10 0-18-3-25h20c-3 7-4 15-3 25z" fill={LEAF} />
      <path d="M113 46c1-10 0-18-3-25M127 46c-1-10 0-18 3-25" fill="none" stroke={INK} strokeWidth="6" />
      <path d="M120 20C112-6 82-14 54-6c4 26 32 40 66 26z" fill={LEAF} stroke={INK} strokeWidth="6" />
      <path d="M120 20c8-26 38-34 66-26-4 26-32 40-66 26z" fill={LEAF} stroke={INK} strokeWidth="6" />
      <path d="M66 0c9-3 18-3 25 0M149-1c7-3 15-3 22-1" fill="none" stroke={LEAF_LIGHT} strokeWidth="5" />
      <path d="M118 17c-7-7-15-11-25-13M122 17c7-7 15-11 25-13" fill="none" stroke={INK} strokeWidth="3" />
    </g>
  );
}

function Face({ mood }: { mood: Mood }) {
  return (
    <g strokeLinecap="round" strokeLinejoin="round">
      <circle cx="120" cy="118" r="76" fill="#fff" stroke={INK} strokeWidth="7" />
      <path d="M182 88c14 40-4 84-46 98 34-22 48-58 46-98z" fill="#DDD9EE" />
      {mood === "proud" ? (
        <path d="M76 114q14-19 28 0M136 114q14-19 28 0" fill="none" stroke={INK} strokeWidth="7" />
      ) : (
        <>
          <ellipse cx="91" cy="110" rx="10" ry={mood === "blank" ? 10 : 15} fill={INK} />
          <ellipse cx="149" cy="110" rx="10" ry={mood === "blank" ? 10 : 15} fill={INK} />
          {mood === "smile" && (
            <>
              <circle cx="95" cy="104" r="4" fill="#fff" />
              <circle cx="153" cy="104" r="4" fill="#fff" />
            </>
          )}
        </>
      )}
      {mood === "blank" ? (
        <path d="M104 150h32" stroke={INK} strokeWidth="6" />
      ) : (
        <>
          <path d="M94 136h52c0 22-10 34-26 34s-26-12-26-34z" fill="#C9403A" stroke={INK} strokeWidth="6" />
          <path d="M103 158c8-8 26-8 34 0-4 7-10 10-17 10s-13-3-17-10z" fill="#FF8E8E" />
        </>
      )}
      {mood !== "blank" && (
        <>
          <ellipse cx="68" cy="136" rx="9" ry="6" fill="#FFB9A8" />
          <ellipse cx="172" cy="136" rx="9" ry="6" fill="#FFB9A8" />
        </>
      )}
    </g>
  );
}

/** 只有頭，給對話框當頭像用 */
export function MascotHead({ mood = "smile", className }: { mood?: Mood; className?: string }) {
  return (
    <svg viewBox="30 -18 180 218" className={className} aria-hidden="true">
      <Sprout />
      <Face mood={mood} />
    </svg>
  );
}

const arm = { fill: "none", stroke: INK, strokeWidth: 13, strokeLinecap: "round", strokeLinejoin: "round" } as const;

function Badge() {
  return (
    <g>
      <path d="M100 198l20 26 20-26" fill="none" stroke={TEAL} strokeWidth="5" strokeLinejoin="round" />
      <rect x="99" y="222" width="42" height="30" rx="5" fill="#fff" stroke={INK} strokeWidth="4.5" />
      <text x="120" y="244" textAnchor="middle" fontSize="20" fontWeight="900" fill={TEAL} fontFamily="Arial, sans-serif">
        AI
      </text>
    </g>
  );
}

function Arms({ pose }: { pose: Pose }) {
  switch (pose) {
    case "wave":
      return (
        <g>
          <path d="M84 212c-22 8-38 0-46-26" {...arm} />
          <circle cx="36" cy="176" r="16" fill={INK} />
          <path d="M12 150l-10-8M26 140l-5-12M8 170H-4" stroke="#FFD84A" strokeWidth="8" strokeLinecap="round" />
          <path d="M156 212c20 6 26 24 20 44" {...arm} />
          <circle cx="174" cy="262" r="14" fill={INK} />
        </g>
      );
    case "thumb":
      return (
        <g>
          <path d="M84 212c-20 10-26 26-20 46" {...arm} />
          <circle cx="66" cy="262" r="14" fill={INK} />
          <path d="M156 214c18 8 36 4 48-12" {...arm} />
          <path d="M192 206v-24c0-4 3-7 7-7h24c5 0 9 4 9 9v20c0 6-5 11-11 11h-18c-6 0-11-3-11-9z" fill={INK} />
          <path d="M202 178v-20" stroke={INK} strokeWidth="13" strokeLinecap="round" />
          <path d="M238 156l9-8M224 144l3-12M246 172l12-1" stroke="#FFD84A" strokeWidth="7" strokeLinecap="round" />
        </g>
      );
    case "oldfile":
      return (
        <g>
          <path d="M84 214c-18 8-22 20-12 32" {...arm} />
          <path d="M156 214c18 8 22 20 12 32" {...arm} />
          <g transform="rotate(-5 120 262)">
            <path d="M64 236h38l9 11h66v52H64z" fill="#E6C27A" stroke={INK} strokeWidth="6" strokeLinejoin="round" />
            <rect x="86" y="260" width="68" height="25" rx="3" fill="#FFF9E8" stroke={INK} strokeWidth="4" />
            <text x="120" y="279" textAnchor="middle" fontSize="19" fontWeight="900" fill={INK} fontFamily="Arial, sans-serif">
              2019
            </text>
            <path d="M177 299l-20-6M177 299l-7-19M177 299l-15-14M161 297c1-4 3-8 7-10M167 283c3 1 6 1 9 0" fill="none" stroke="#fff" strokeWidth="2.5" />
          </g>
          <circle cx="66" cy="252" r="13" fill={INK} />
          <circle cx="176" cy="250" r="13" fill={INK} />
        </g>
      );
    case "button":
      return (
        <g>
          <path d="M84 212c-20-4-34-18-38-38" {...arm} />
          <circle cx="45" cy="164" r="15" fill={INK} />
          <path d="M156 214c22 0 36 8 46 24" {...arm} />
          <path d="M172 276h66l8 30h-82z" fill="#5C6B55" stroke={INK} strokeWidth="6" strokeLinejoin="round" />
          <path d="M182 276c0-15 10-22 23-22s23 7 23 22z" fill={CORAL} stroke={INK} strokeWidth="6" strokeLinejoin="round" />
          <circle cx="205" cy="245" r="15" fill={INK} />
          <path d="M238 246l12-8M232 230l7-11M172 246l-10-6" stroke="#FFD84A" strokeWidth="7" strokeLinecap="round" />
        </g>
      );
    case "poem":
      return (
        <g>
          <path d="M84 214c-22 8-32 0-40-18" {...arm} />
          <g transform="rotate(-10 34 170)">
            <path d="M2 138h58v70H2z" fill="#FFF9E8" stroke={INK} strokeWidth="6" strokeLinejoin="round" />
            <path d="M14 156h34M14 170h34M14 184h20" stroke="#B7AFA2" strokeWidth="5" strokeLinecap="round" />
          </g>
          <circle cx="46" cy="202" r="14" fill={INK} />
          <path d="M156 214c22 4 38-6 46-26" {...arm} />
          <path d="M196 196l28-50 14 8-28 50-15 8z" fill={CORAL} stroke={INK} strokeWidth="5" strokeLinejoin="round" />
          <circle cx="205" cy="184" r="14" fill={INK} />
          <path d="M250 118l5 12 12 5-12 5-5 12-5-12-12-5 12-5zM222 96l3 8 8 3-8 3-3 8-3-8-8-3 8-3z" fill="#FFD84A" stroke={INK} strokeWidth="3.5" strokeLinejoin="round" />
        </g>
      );
    case "juggle":
      return (
        <g>
          <path d="M84 212c-24 6-40-2-50-22" {...arm} />
          <circle cx="32" cy="182" r="15" fill={INK} />
          <path d="M156 212c24 6 40-2 50-22" {...arm} />
          <circle cx="208" cy="182" r="15" fill={INK} />
          <g strokeLinejoin="round" stroke={INK} strokeWidth="5">
            <path d="M-6 92l40-8 9 44-40 8z" fill="#FFF9E8" />
            <path d="M208 78l40 9-10 44-40-9z" fill="#FFF9E8" />
            <path d="M-12 24l36 6-7 38-36-6z" fill="#BFE6E2" />
            <path d="M226 14l36-6 7 38-36 6z" fill="#FFD9CC" />
          </g>
        </g>
      );
  }
}

/** 全身。viewBox 兩邊留了放道具的空間 */
export function Mascot({ pose, mood = "proud", className }: { pose: Pose; mood?: Mood; className?: string }) {
  return (
    <svg viewBox="-28 -18 300 344" className={className} aria-hidden="true">
      <path d="M104 268v40M136 268v40" {...arm} />
      <path d="M106 314H88M134 314h18" stroke={INK} strokeWidth="15" strokeLinecap="round" />
      <path
        d="M96 184h48c14 0 18 12 19 28l3 48c0 10-6 14-14 14H88c-8 0-14-4-14-14l3-48c1-16 5-28 19-28z"
        fill="#fff"
        stroke={INK}
        strokeWidth="7"
        strokeLinejoin="round"
      />
      <path d="M160 214l3 44c0 8-4 12-12 12h-14c14-10 20-28 23-56z" fill="#DDD9EE" />
      <Badge />
      <Sprout />
      <Face mood={mood} />
      <Arms pose={pose} />
    </svg>
  );
}

export const POSE_FOR = { proof: "thumb", which: "oldfile", limit: "button", fact: "poem", all: "juggle" } as const;
