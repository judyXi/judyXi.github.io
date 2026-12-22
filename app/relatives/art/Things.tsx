// 桌上的東西。一樣是色塊，顏色寫在屬性上。
import { INK } from "./People";

const line = { fill: "none", strokeLinecap: "round" as const, strokeLinejoin: "round" as const };

const Plate = ({ rx = 60, ry = 15 }: { rx?: number; ry?: number }) => (
  <g>
    <ellipse cx="0" cy="4" rx={rx} ry={ry} fill="#C9D8DC" />
    <ellipse cx="0" cy="0" rx={rx} ry={ry} fill="#FDFBF4" />
    <ellipse cx="0" cy="0" rx={rx * 0.78} ry={ry * 0.72} fill="#E6EEEC" />
  </g>
);

export const Fish = () => (
  <g>
    <Plate rx={78} ry={18} />
    <path d="M44-6l30-20q-2 20 0 34z" fill="#D06A34" />
    <path d="M-62-4C-46-34 14-36 50-6 16 14-44 14-62-4z" fill="#E8894A" />
    <path d="M-30-24C-20-14-20 0-30 8-46 6-58 0-62-4-56-14-44-22-30-24z" fill="#F3AA70" />
    <path d="M-10-18l10 16M10-18l10 16M-24-12" {...line} stroke="#B85423" strokeWidth="4" />
    <circle cx="-44" cy="-9" r="4.500" fill="#fff" />
    <circle cx="-44" cy="-9" r="2.200" fill={INK} />
    <path d="M-8-28q10-10 22-4M8-32q10-6 20 2" {...line} stroke="#5EA861" strokeWidth="4" />
  </g>
);

export const HotPot = () => (
  <g>
    <path d="M-58-22h116l-8 30q-50 16-100 0z" fill="#8D9AA5" />
    <ellipse cx="0" cy="-22" rx="58" ry="16" fill="#B9C4CC" />
    <ellipse cx="0" cy="-22" rx="50" ry="12" fill="#E9A85A" />
    <circle cx="-22" cy="-25" r="9" fill="#FFF4E2" />
    <circle cx="-4" cy="-20" r="8" fill="#F7D3BF" />
    <circle cx="18" cy="-26" r="9" fill="#FFF4E2" />
    <path d="M26-18q8-6 14 0M-40-20q6-6 12 0" {...line} stroke="#5EA861" strokeWidth="5" />
    <path d="M-66-16h10M56-16h10" {...line} stroke="#5E6B76" strokeWidth="7" />
  </g>
);

export const Steam = () => (
  <g className="rl-steam" opacity=".75">
    <path d="M-20-44q-10-12 0-24t0-24M4-46q-10-12 0-24t0-26M26-44q-10-12 0-24t0-22" {...line} stroke="#fff" strokeWidth="6" />
  </g>
);

export const Chicken = () => (
  <g>
    <Plate rx={58} ry={15} />
    <path d="M-40-2C-42-34 2-44 26-24 40-14 38-2 30 2-6 10-26 8-40-2z" fill="#D98A35" />
    <path d="M-22-22C-12-34 8-34 18-26" {...line} stroke="#F0B062" strokeWidth="6" />
    <path d="M20-10c14-6 22-14 28-22" {...line} stroke="#C97826" strokeWidth="13" />
    <circle cx="51" cy="-36" r="5.500" fill="#FFF4E2" />
    <circle cx="45" cy="-40" r="5.500" fill="#FFF4E2" />
  </g>
);

export const Oranges = () => (
  <g>
    <Plate rx={50} ry={13} />
    {[[-20, -12], [18, -12], [0, -16], [0, -36]].map(([x, y]) => (
      <g key={`${x},${y}`}>
        <circle cx={x} cy={y} r="17" fill="#F39A2B" />
        <path d={`M${x - 9} ${y - 7}q4-5 9-5`} {...line} stroke="#FBC46D" strokeWidth="4" />
        <path d={`M${x + 1} ${y - 16}q6-8 12-5-3 7-12 5z`} fill="#4E9A58" />
      </g>
    ))}
  </g>
);

export const Greens = () => (
  <g>
    <Plate rx={46} ry={12} />
    <path d="M-30-4q4-20 20-16 4-14 18-8 14-4 14 10 12 2 8 14-28 8-60 0z" fill="#5CA35E" />
    <path d="M-16-8q4-8 12-8M8-8q4-8 12-6" {...line} stroke="#8FCB85" strokeWidth="4" />
  </g>
);

export const Bowl = ({ rice = true }: { rice?: boolean }) => (
  <g>
    {rice && <path d="M-26-12C-24-32 24-32 26-12z" fill="#FFFDF6" />}
    <path d="M-30-12h60c-2 18-12 26-20 28h-20c-8-2-18-10-20-28z" fill="#F6F1E4" />
    <path d="M-28-4h56" {...line} stroke="#D3493A" strokeWidth="4" />
  </g>
);

export const Cup = ({ fill = "#F2B632" }: { fill?: string }) => (
  <g>
    <path d="M-14-30h28l-4 34h-20z" fill="#EAF3F3" opacity=".85" />
    <path d="M-12-16h24l-3 18h-18z" fill={fill} />
  </g>
);

export const RedEnvelope = () => (
  <g>
    <rect x="-22" y="-32" width="44" height="64" rx="5" fill="#D7372C" />
    <path d="M-22-27a5 5 0 0 1 5-5h34a5 5 0 0 1 5 5q-22 24-44 0z" fill="#B62820" />
    <circle cx="0" cy="-10" r="7" fill="#F5C242" />
  </g>
);

/** 「春」字的輪廓（粉圓體），用路徑才能畫進結果卡的圖 */
const SPRING =
  "M302 -32Q200 -38 207 64V232Q207 265 216 287Q135 212 91 212Q55 212 55 253Q55 274 103 301Q144 326 182 354Q219 383 252 414H107Q68 414 68 448Q68 482 107 482H311Q325 502 338 522Q351 542 361 561H180Q143 561 143 594Q143 627 180 627H393L416 686H132Q94 686 94 720Q94 755 132 755H435L438 772Q446 824 481 824Q522 824 522 793L519 773L513 755H867Q906 755 906 720Q906 686 867 686H495L473 627H820Q856 627 856 593Q856 561 820 561H640Q648 545 660 525Q672 505 688 482H892Q930 482 930 448Q930 414 892 414H748Q782 383 822 358Q861 334 906 314Q945 298 945 271Q945 229 904 229Q888 229 857 247Q826 265 775 305Q795 277 794 232V64Q794 13 772 -11Q750 -35 699 -32ZM396 482H609Q598 502 587 522Q576 543 567 561H443Q436 545 424 526Q412 506 396 482ZM752 323H753Q717 352 693 375Q669 398 656 414H343Q319 389 298 367Q277 345 257 326Q268 331 281 332Q294 334 309 334H693Q731 334 752 323ZM283 186H719V240Q719 269 688 271H314Q283 271 283 240ZM320 32H681Q717 32 719 70V126H283V70Q283 34 320 32Z";
const QUESTION =
  "M500 180Q456 180 456 223V256Q456 309 476 349Q494 389 549 439L596 480Q652 533 652 586Q652 699 504 699Q414 699 376 651Q366 638 358 618Q349 597 342 571Q332 529 297 529Q252 529 252 574Q252 620 283 672Q345 779 507 779Q621 779 684 725Q744 668 744 586Q744 504 651 421L597 373Q542 323 542 255V224Q542 180 500 180ZM500 -21Q473 -21 453 0Q435 18 435 46Q435 73 454 92Q474 111 502 111Q528 111 547 92Q565 73 565 46Q565 31 561 19Q557 7 546 -1Q526 -21 500 -21Z";

/** 紅紙斜著貼的「春」，中心 (0, 0) */
export const SpringPaper = () => (
  <g>
    <rect x="-36" y="-36" width="72" height="72" rx="4" fill="#D7372C" transform="rotate(45)" />
    <path d={SPRING} fill="#FCE3A6" transform="translate(-28 22) scale(.056 -.056)" />
  </g>
);

export const QuestionMark = ({ fill = INK, size = 60 }: { fill?: string; size?: number }) => (
  <path d={QUESTION} fill={fill} stroke={fill} strokeWidth="34" strokeLinejoin="round" transform={`translate(${-size / 2} ${size * 0.38}) scale(${size / 1000} ${-size / 1000})`} />
);

const HMM =
  "M462 331Q422 331 402 349Q383 367 384 409V725Q384 806 462 802H809Q849 802 868 784Q888 765 885 723V411Q885 325 809 331ZM175 139Q90 139 94 220V658Q94 700 113 720Q132 740 175 738H256Q300 738 320 719Q341 700 338 658V220Q338 177 319 157Q300 137 256 139ZM483 399H785Q813 399 813 427V706Q813 733 785 734H483Q459 734 457 707V426Q457 401 483 399ZM513 424Q480 424 480 455Q480 475 504 490Q572 531 590 589H515Q481 589 481 620Q481 633 490 641Q499 649 515 649H601Q602 659 602 669Q603 679 603 690Q603 721 633 721Q663 721 663 690Q663 683 662 672Q662 661 662 649H759Q775 649 784 641Q792 633 792 620Q792 589 759 589H677Q694 560 719 534Q744 509 779 486Q798 474 798 457Q798 425 767 425Q761 425 752 429Q742 433 726 445Q670 486 638 550Q628 527 613 506Q598 485 581 467Q538 424 513 424ZM195 214H236Q267 214 269 246V633Q269 663 236 665H195Q180 665 172 656Q164 647 163 633V246Q163 214 195 214ZM699 171Q679 171 652 205Q643 217 634 230Q624 243 617 250Q601 266 601 279Q601 310 628 310Q642 310 658 301Q673 292 691 270Q715 243 724 229Q733 215 733 207Q733 189 726 180Q719 171 699 171ZM638 -50Q601 -50 576 -48Q550 -45 536 -41Q518 -36 508 -23Q497 -10 497 11V219Q497 264 534 264Q569 264 569 219V52Q569 33 582 29Q596 25 638 23Q709 20 716 33Q724 46 724 88Q724 127 758 127Q799 127 799 85Q799 54 795 30Q791 5 781 -12Q760 -50 657 -50ZM368 -8Q330 -8 330 27Q330 32 332 40Q334 47 339 58Q350 84 359 116Q368 149 374 189Q382 240 412 240Q448 240 448 205Q448 180 439 138Q430 96 410 38Q393 -8 368 -8ZM909 11Q884 11 865 53Q849 93 834 124Q818 156 806 178Q796 195 796 205Q796 236 830 236Q850 236 867 211Q906 150 926 108Q947 65 947 45Q947 30 938 20Q929 11 909 11Z";
export const Hmm = ({ size = 60 }: { size?: number }) => (
  <path d={HMM} fill={INK} stroke={INK} strokeWidth="16" transform={`translate(${-size / 2} ${size * 0.38}) scale(${size / 1000} ${-size / 1000})`} />
);

/** 泡泡框，尾巴朝下。中心 (0, 0) */
export const Bubble = ({ w, h, tail = 0, fill = "#fff" }: { w: number; h: number; tail?: number; fill?: string }) => (
  <g fill={fill}>
    <rect x={-w / 2} y={-h / 2} width={w} height={h} rx={Math.min(h / 2, 30)} />
    <path d={`M${tail - 14} ${h / 2 - 4}h28l-10 26z`} />
  </g>
);
