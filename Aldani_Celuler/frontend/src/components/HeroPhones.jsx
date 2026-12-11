/**
 * Ilustrasi 3 HP yang dibuat dengan SVG murni (tanpa foto/logo merek):
 * kiri = sisi belakang dengan modul kamera triple, tengah = layar kunci,
 * kanan = HP Android dengan kamera punch-hole.
 */
export default function HeroPhones() {
  return (
    <svg className="hero-phones" viewBox="0 0 440 320" aria-hidden="true" focusable="false">
      <defs>
        <linearGradient id="hpFrame" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#eef1f5" />
          <stop offset=".35" stopColor="#8d98a8" />
          <stop offset=".62" stopColor="#dde2ea" />
          <stop offset="1" stopColor="#6f7a8a" />
        </linearGradient>
        <linearGradient id="hpFrameDark" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#5a606a" />
          <stop offset=".5" stopColor="#2b2f36" />
          <stop offset="1" stopColor="#4a505a" />
        </linearGradient>
        <linearGradient id="hpWallA" x1="0" y1="0" x2=".7" y2="1">
          <stop offset="0" stopColor="#16215c" />
          <stop offset=".42" stopColor="#5b3a9b" />
          <stop offset=".78" stopColor="#e0587a" />
          <stop offset="1" stopColor="#f6a35c" />
        </linearGradient>
        <linearGradient id="hpWallB" x1="0" y1="0" x2=".6" y2="1">
          <stop offset="0" stopColor="#074e57" />
          <stop offset=".5" stopColor="#17a398" />
          <stop offset="1" stopColor="#86dcbd" />
        </linearGradient>
        <linearGradient id="hpBack" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#4a5a7c" />
          <stop offset=".55" stopColor="#252d42" />
          <stop offset="1" stopColor="#323d58" />
        </linearGradient>
        <linearGradient id="hpGlare" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#fff" stopOpacity=".30" />
          <stop offset="1" stopColor="#fff" stopOpacity="0" />
        </linearGradient>
        <radialGradient id="hpLens" cx=".35" cy=".3" r=".8">
          <stop offset="0" stopColor="#3b4d86" />
          <stop offset=".45" stopColor="#0d1226" />
          <stop offset="1" stopColor="#030409" />
        </radialGradient>
        <filter id="hpBlur" x="-20%" y="-200%" width="140%" height="500%">
          <feGaussianBlur stdDeviation="7" />
        </filter>
        <clipPath id="hpScreenA"><rect x="166" y="32" width="108" height="256" rx="18" /></clipPath>
        <clipPath id="hpScreenB"><rect x="281" y="57" width="94" height="226" rx="15" /></clipPath>
      </defs>

      {/* bayangan lantai */}
      <ellipse cx="220" cy="308" rx="165" ry="9" fill="#000" opacity=".42" filter="url(#hpBlur)" />

      {/* ===== KIRI: sisi belakang, modul kamera triple ===== */}
      <g transform="rotate(-11 112 175)">
        <rect x="60" y="52" width="104" height="236" rx="22" fill="url(#hpFrame)" />
        <rect x="63" y="55" width="98" height="230" rx="19.5" fill="url(#hpBack)" />
        <rect x="63" y="55" width="98" height="230" rx="19.5" fill="url(#hpGlare)" opacity=".55" />
        {/* tombol samping */}
        <rect x="57.5" y="96" width="3" height="22" rx="1.5" fill="#aab3c0" />
        <rect x="57.5" y="124" width="3" height="22" rx="1.5" fill="#aab3c0" />
        <rect x="163.5" y="110" width="3" height="38" rx="1.5" fill="#aab3c0" />
        {/* modul kamera */}
        <rect x="71" y="63" width="50" height="52" rx="13" fill="#1a2132" stroke="#8d98a8" strokeOpacity=".55" strokeWidth="1" />
        {[[88, 79], [88, 100], [108, 89]].map(([cx, cy]) => (
          <g key={`${cx}-${cy}`}>
            <circle cx={cx} cy={cy} r="10.5" fill="#0a0d16" stroke="#9aa5b6" strokeWidth="1.6" />
            <circle cx={cx} cy={cy} r="7" fill="url(#hpLens)" />
            <circle cx={cx - 2} cy={cy - 2.2} r="1.6" fill="#fff" opacity=".75" />
          </g>
        ))}
        <circle cx="109" cy="72" r="3.2" fill="#f5e6b3" />
        <circle cx="109" cy="106" r="1.8" fill="#0a0d16" />
      </g>

      {/* ===== KANAN: Android, kamera punch-hole ===== */}
      <g transform="rotate(11 328 175)">
        <rect x="276" y="52" width="104" height="236" rx="20" fill="url(#hpFrameDark)" />
        <rect x="278.5" y="54.5" width="99" height="231" rx="17.5" fill="#050507" />
        <rect x="281" y="57" width="94" height="226" rx="15" fill="url(#hpWallB)" />
        <g clipPath="url(#hpScreenB)">
          <path d="M281 200 C305 178 340 214 375 188 V283 H281 Z" fill="#fff" opacity=".13" />
          <path d="M281 226 C312 206 346 240 375 216 V283 H281 Z" fill="#fff" opacity=".10" />
          <path d="M281 57 H375 V120 L281 170 Z" fill="url(#hpGlare)" opacity=".8" />
        </g>
        <circle cx="328" cy="66" r="3.6" fill="#000" stroke="#1b1d26" strokeWidth="1" />
        <text x="288" y="69" fontSize="6.5" fontWeight="700" fill="#fff" fontFamily="Manrope, Arial, sans-serif">09.41</text>
        <rect x="353" y="64.5" width="13" height="6" rx="1.8" fill="none" stroke="#fff" strokeWidth=".9" opacity=".9" />
        <rect x="354.4" y="65.9" width="8" height="3.2" rx=".8" fill="#fff" opacity=".9" />
        {/* widget cuaca */}
        <rect x="289" y="92" width="78" height="40" rx="11" fill="#fff" opacity=".22" />
        <text x="298" y="116" fontSize="18" fontWeight="700" fill="#fff" fontFamily="Manrope, Arial, sans-serif">31°</text>
        <text x="346" y="108" fontSize="6.5" fontWeight="700" fill="#fff" fontFamily="Manrope, Arial, sans-serif" textAnchor="middle">MEDAN</text>
        <text x="346" y="119" fontSize="6" fill="#fff" opacity=".85" fontFamily="Manrope, Arial, sans-serif" textAnchor="middle">Cerah berawan</text>
        {/* ikon aplikasi */}
        {[["#25d366", 297], ["#ffb400", 316], ["#3b82f6", 335], ["#ef4444", 354]].map(([fill, cx]) => (
          <rect key={cx} x={cx - 7} y="236" width="14" height="14" rx="4.5" fill={fill} opacity=".95" />
        ))}
        <rect x="313" y="270" width="30" height="3" rx="1.5" fill="#fff" opacity=".75" />
        {/* tombol samping */}
        <rect x="378" y="104" width="3" height="16" rx="1.5" fill="#666d78" />
        <rect x="378" y="130" width="3" height="34" rx="1.5" fill="#666d78" />
      </g>

      {/* ===== TENGAH: layar kunci ===== */}
      <g>
        <rect x="160" y="26" width="120" height="268" rx="25" fill="url(#hpFrame)" />
        <rect x="163" y="29" width="114" height="262" rx="22" fill="#08080d" />
        <rect x="166" y="32" width="108" height="256" rx="19" fill="url(#hpWallA)" />
        <g clipPath="url(#hpScreenA)">
          <circle cx="262" cy="214" r="62" fill="#ffd9a0" opacity=".16" />
          <circle cx="188" cy="250" r="46" fill="#fff" opacity=".07" />
          <path d="M166 32 H274 V118 L166 192 Z" fill="url(#hpGlare)" />
        </g>
        {/* dynamic island */}
        <rect x="200" y="40" width="40" height="11.5" rx="5.75" fill="#000" />
        <circle cx="232" cy="45.7" r="2" fill="#10131f" />
        {/* status bar */}
        <text x="177" y="49" fontSize="7" fontWeight="700" fill="#fff" fontFamily="Manrope, Arial, sans-serif">9:41</text>
        <g fill="#fff">
          <rect x="246" y="45" width="2" height="3.5" rx=".5" />
          <rect x="249.5" y="43.5" width="2" height="5" rx=".5" />
          <rect x="253" y="42" width="2" height="6.5" rx=".5" />
          <rect x="258" y="42.3" width="12" height="6.2" rx="2" fill="none" stroke="#fff" strokeWidth=".9" />
          <rect x="259.4" y="43.7" width="8" height="3.4" rx=".9" />
        </g>
        {/* jam layar kunci */}
        <text x="220" y="84" fontSize="9" fill="#fff" opacity=".9" textAnchor="middle" fontFamily="Manrope, Arial, sans-serif">Jumat, 11 Desember</text>
        <text x="220" y="125" fontSize="41" fontWeight="300" fill="#fff" textAnchor="middle" fontFamily="Manrope, Arial, sans-serif">9:41</text>
        {/* tombol senter & kamera */}
        <circle cx="185" cy="262" r="9.5" fill="#000" opacity=".38" />
        <circle cx="255" cy="262" r="9.5" fill="#000" opacity=".38" />
        <path d="M182.5 258.5 h5 l-1 3.5 h-3 z M183.8 262.8 h2.4 v4 h-2.4 z" fill="#fff" opacity=".9" />
        <rect x="251" y="259" width="8" height="6.5" rx="1.6" fill="none" stroke="#fff" strokeWidth="1" opacity=".9" />
        <circle cx="255" cy="262.2" r="1.7" fill="#fff" opacity=".9" />
        <rect x="205" y="280" width="30" height="3.2" rx="1.6" fill="#fff" opacity=".78" />
        {/* tombol samping */}
        <rect x="157.5" y="74" width="3" height="13" rx="1.5" fill="#aab3c0" />
        <rect x="157.5" y="96" width="3" height="26" rx="1.5" fill="#aab3c0" />
        <rect x="157.5" y="130" width="3" height="26" rx="1.5" fill="#aab3c0" />
        <rect x="279.5" y="108" width="3" height="42" rx="1.5" fill="#aab3c0" />
      </g>
    </svg>
  );
}
