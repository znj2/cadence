import type { CompanionType } from '../types';

interface CompanionArtProps {
  type: CompanionType;
  outfit: string | null;
  haircut: string | null;
  mood?: 'idle' | 'happy';
  className?: string;
}

const INK = '#3A2B22';

function Eye({
  cx,
  cy,
  happy,
  rx = 5.2,
  ry = 6.4,
}: {
  cx: number;
  cy: number;
  happy: boolean;
  rx?: number;
  ry?: number;
}) {
  if (happy) {
    return (
      <path
        d={`M${cx - 7} ${cy + 2} Q${cx} ${cy - 6} ${cx + 7} ${cy + 2}`}
        fill="none"
        stroke="#2A1D18"
        strokeWidth="3.2"
        strokeLinecap="round"
      />
    );
  }
  return (
    <g className="companion-eye">
      <ellipse cx={cx} cy={cy} rx={rx} ry={ry} fill="#2A1D18" stroke="none" />
      <circle cx={cx + 1.7} cy={cy - 2.3} r="1.7" fill="#FFFFFF" stroke="none" />
    </g>
  );
}

function ShibaBase({ happy }: { happy: boolean }) {
  return (
    <g stroke={INK} strokeWidth="3" strokeLinejoin="round" strokeLinecap="round">
      {/* Curled tail */}
      <g fill="none">
        <path
          d="M142 174 C176 178 195 150 180 126 C169 108 148 118 155 136 C159 146 172 142 168 132"
          stroke={INK}
          strokeWidth="25"
        />
        <path
          d="M142 174 C176 178 195 150 180 126 C169 108 148 118 155 136 C159 146 172 142 168 132"
          stroke="#D98C4D"
          strokeWidth="19"
        />
      </g>

      {/* Ears */}
      <path d="M70 87 L63 44 L98 64 Z" fill="#D98C4D" />
      <path d="M72 77 L69 57 L86 67 Z" fill="#F3D9BC" stroke="none" />
      <path d="M150 87 L157 44 L122 64 Z" fill="#D98C4D" />
      <path d="M148 77 L151 57 L134 67 Z" fill="#F3D9BC" stroke="none" />

      {/* Body */}
      <path d="M78 196 C62 182 66 148 84 134 L136 134 C154 148 158 182 142 196 Z" fill="#D98C4D" />
      <path
        d="M92 150 C84 166 86 186 94 196 L126 196 C134 186 136 166 128 150 C118 142 102 142 92 150 Z"
        fill="#F8E9D2"
        stroke="none"
      />
      <ellipse cx="89" cy="194" rx="14" ry="9" fill="#FBF0DE" />
      <ellipse cx="131" cy="194" rx="14" ry="9" fill="#FBF0DE" />
      <path d="M85 192 L85 198 M93 192 L93 198 M127 192 L127 198 M135 192 L135 198" fill="none" strokeWidth="2" />

      {/* Head */}
      <path
        d="M63 104 C63 77 83 61 110 61 C137 61 157 77 157 104 C157 130 138 145 110 145 C82 145 63 130 63 104 Z"
        fill="#D98C4D"
      />
      <path d="M102 62 L108 55 L112 62 L118 57 L121 64" fill="#D98C4D" strokeWidth="2.6" />

      {/* Cream face markings */}
      <ellipse cx="86" cy="125" rx="19" ry="13" fill="#F8E9D2" stroke="none" />
      <ellipse cx="134" cy="125" rx="19" ry="13" fill="#F8E9D2" stroke="none" />
      <ellipse cx="110" cy="129" rx="23" ry="15" fill="#FBF0DE" stroke="none" />
      <ellipse cx="87" cy="91" rx="6.5" ry="4" fill="#F8E9D2" stroke="none" />
      <ellipse cx="133" cy="91" rx="6.5" ry="4" fill="#F8E9D2" stroke="none" />

      {/* Eyes */}
      <Eye cx={89} cy={106} happy={happy} />
      <Eye cx={131} cy={106} happy={happy} />

      {/* Nose and mouth */}
      <path d="M104 117 Q110 113 116 117 Q115 123 110 126 Q105 123 104 117 Z" fill="#2A1D18" stroke="none" />
      <path d="M110 126 L110 130 M110 130 Q104 135 99 131 M110 130 Q116 135 121 131" fill="none" strokeWidth="2.4" />
    </g>
  );
}

function ChickBase({ happy }: { happy: boolean }) {
  return (
    <g stroke={INK} strokeWidth="3" strokeLinejoin="round" strokeLinecap="round">
      {/* Feet */}
      <g fill="none" stroke="#C9862F" strokeWidth="4">
        <path d="M99 188 L99 199 M99 199 L92 202 M99 199 L106 202" />
        <path d="M121 188 L121 199 M121 199 L114 202 M121 199 L128 202" />
      </g>

      {/* Body */}
      <path
        d="M110 88 C148 88 168 116 166 148 C164 180 140 196 110 196 C80 196 56 180 54 148 C52 116 72 88 110 88 Z"
        fill="#F2C864"
      />

      {/* Base tuft */}
      <path d="M105 91 Q100 79 107 80 Q108 72 114 81 Q119 76 118 91" fill="#F2C864" strokeWidth="2.6" />

      {/* Wings */}
      <path d="M57 139 C38 146 38 168 59 174 C68 162 67 150 57 139 Z" fill="#E8B84E" />
      <path d="M163 139 C182 146 182 168 161 174 C152 162 153 150 163 139 Z" fill="#E8B84E" />

      {/* Belly */}
      <ellipse cx="110" cy="155" rx="32" ry="30" fill="#F8E3A0" stroke="none" />

      {/* Soft cheeks */}
      <ellipse cx="78" cy="141" rx="7.5" ry="4.5" fill="#F6D77F" stroke="none" />
      <ellipse cx="142" cy="141" rx="7.5" ry="4.5" fill="#F6D77F" stroke="none" />

      {/* Eyes */}
      <Eye cx={90} cy={121} happy={happy} />
      <Eye cx={130} cy={121} happy={happy} />

      {/* Beak */}
      <path d="M100 131 Q110 124 120 131 Q117 141 110 143 Q103 141 100 131 Z" fill="#D98B3A" />
      <path d="M104 135 Q110 138 116 135" fill="none" strokeWidth="2.2" />
    </g>
  );
}

function Haircut({ type, haircut }: { type: CompanionType; haircut: string | null }) {
  if (!haircut) return null;
  const isShiba = type === 'shiba';
  const fill = isShiba ? '#E8A364' : '#F7D774';

  if (haircut === 'fluffy') {
    return (
      <g stroke={INK} strokeWidth="3" strokeLinejoin="round" strokeLinecap="round">
        {isShiba ? (
          <>
            <path
              d="M70 93 C64 72 78 52 100 52 C104 44 120 44 124 52 C146 52 158 72 150 93 C144 83 136 89 130 77 C122 89 112 79 106 89 C96 79 86 89 78 79 C76 85 72 89 70 93 Z"
              fill={fill}
            />
            <path d="M104 53 Q102 42 110 46 Q116 40 118 53" fill={fill} />
          </>
        ) : (
          <>
            <path
              d="M84 101 C78 81 92 68 98 81 C98 64 118 62 116 81 C128 68 143 82 136 101 C122 93 98 93 84 101 Z"
              fill={fill}
            />
            <path d="M104 69 Q100 57 108 60 Q111 53 115 62 Q121 58 120 70" fill={fill} />
          </>
        )}
      </g>
    );
  }

  if (haircut === 'topknot') {
    return (
      <g stroke={INK} strokeWidth="3" strokeLinejoin="round" strokeLinecap="round">
        {isShiba ? (
          <>
            <circle cx="110" cy="38" r="14" fill={fill} />
            <path d="M98 55 Q110 61 122 55" fill="none" />
            <path d="M104 34 Q108 30 114 32" fill="none" stroke="#F8D4A5" strokeWidth="2.4" />
          </>
        ) : (
          <>
            <circle cx="110" cy="72" r="13" fill={fill} />
            <path d="M101 86 Q110 80 119 86" fill="none" />
            <path d="M104 68 Q108 65 113 67" fill="none" stroke="#FFF0C2" strokeWidth="2.4" />
          </>
        )}
      </g>
    );
  }

  if (haircut === 'mohawk') {
    return (
      <g stroke={INK} strokeWidth="3" strokeLinejoin="round" strokeLinecap="round">
        {isShiba ? (
          <path
            d="M96 69 C91 56 91 40 96 27 C101 35 104 44 106 51 C108 38 112 24 118 18 C120 32 120 44 122 53 C128 42 135 34 143 30 C139 46 132 62 124 71 Z"
            fill="#D98C4D"
          />
        ) : (
          <path
            d="M97 95 C91 81 93 64 98 53 C103 62 106 72 108 79 C110 64 114 48 120 40 C122 57 122 71 124 80 C130 70 135 63 141 58 C138 76 133 91 126 99 Z"
            fill={fill}
          />
        )}
      </g>
    );
  }

  return null;
}

function Outfit({ type, outfit }: { type: CompanionType; outfit: string | null }) {
  if (!outfit) return null;
  const isShiba = type === 'shiba';

  if (outfit === 'bandana') {
    return (
      <g stroke={INK} strokeWidth="3" strokeLinejoin="round" strokeLinecap="round">
        {isShiba ? (
          <>
            <path d="M74 137 Q110 151 146 137 L148 146 Q110 161 72 146 Z" fill="#4E7B84" />
            <path d="M81 147 Q110 160 139 147 L110 176 Z" fill="#5C8D96" />
            <circle cx="110" cy="151" r="4.2" fill="#3E6871" stroke="none" />
            <path d="M110 158 L106 168 M110 158 L114 167" fill="none" stroke="#DDE9E7" strokeWidth="2" />
          </>
        ) : (
          <>
            <path d="M65 143 Q110 159 155 143 L157 152 Q110 169 63 152 Z" fill="#4E7B84" />
            <path d="M72 153 Q110 168 148 153 L110 184 Z" fill="#5C8D96" />
            <circle cx="110" cy="158" r="4.2" fill="#3E6871" stroke="none" />
            <path d="M110 165 L106 175 M110 165 L114 174" fill="none" stroke="#DDE9E7" strokeWidth="2" />
          </>
        )}
      </g>
    );
  }

  if (outfit === 'scarf') {
    return (
      <g stroke={INK} strokeWidth="3" strokeLinejoin="round" strokeLinecap="round">
        {isShiba ? (
          <>
            <path d="M72 131 Q110 146 148 131 L149 146 Q110 161 71 146 Z" fill="#C9A676" />
            <path d="M84 147 L101 148 L105 185 Q94 190 83 184 Z" fill="#C9A676" />
            <path d="M75 137 Q110 151 146 137" fill="none" stroke="#F4E8D5" strokeWidth="4" />
            <path d="M85 158 L102 159 M85 170 L103 171 M85 181 L104 182" fill="none" stroke="#F4E8D5" strokeWidth="3" />
          </>
        ) : (
          <>
            <path d="M64 141 Q110 157 156 141 L157 155 Q110 172 63 155 Z" fill="#C9A676" />
            <path d="M74 156 L91 158 L95 190 Q84 194 73 189 Z" fill="#C9A676" />
            <path d="M67 147 Q110 163 154 147" fill="none" stroke="#F4E8D5" strokeWidth="4" />
            <path d="M76 166 L93 167 M77 177 L94 178 M78 186 L94 187" fill="none" stroke="#F4E8D5" strokeWidth="3" />
          </>
        )}
      </g>
    );
  }

  if (outfit === 'hoodie') {
    return (
      <g stroke={INK} strokeWidth="3" strokeLinejoin="round" strokeLinecap="round">
        {isShiba ? (
          <>
            <path d="M76 148 C88 138 132 138 144 148 L154 194 Q110 202 66 194 Z" fill="#6F8D7A" />
            <path d="M88 172 Q110 180 132 172 L136 188 Q110 196 84 188 Z" fill="#5E7C69" />
            <path d="M101 145 L101 162 M119 145 L119 162" fill="none" stroke="#F3EEE4" strokeWidth="2.4" />
            <circle cx="101" cy="163" r="2.3" fill="#F3EEE4" stroke="none" />
            <circle cx="119" cy="163" r="2.3" fill="#F3EEE4" stroke="none" />
            <ellipse cx="88" cy="195" rx="13" ry="8" fill="#FBF0DE" strokeWidth="2.6" />
            <ellipse cx="132" cy="195" rx="13" ry="8" fill="#FBF0DE" strokeWidth="2.6" />
          </>
        ) : (
          <>
            <path d="M62 152 C76 142 144 142 158 152 L162 192 Q110 202 58 192 Z" fill="#6F8D7A" />
            <path d="M86 172 Q110 180 134 172 L138 188 Q110 195 82 188 Z" fill="#5E7C69" />
            <path d="M100 149 L100 165 M120 149 L120 165" fill="none" stroke="#F3EEE4" strokeWidth="2.4" />
            <circle cx="100" cy="166" r="2.3" fill="#F3EEE4" stroke="none" />
            <circle cx="120" cy="166" r="2.3" fill="#F3EEE4" stroke="none" />
          </>
        )}
      </g>
    );
  }

  return null;
}

export function CompanionArt({ type, outfit, haircut, mood = 'idle', className = '' }: CompanionArtProps) {
  const happy = mood === 'happy';
  return (
    <svg
      className={`companion-art ${happy ? 'is-happy' : ''} ${className}`}
      viewBox="0 0 220 220"
      role="img"
      aria-label={type === 'shiba' ? 'A small Shiba companion' : 'A small chick companion'}
    >
      <ellipse className="companion-shadow" cx="110" cy="201" rx="54" ry="8" fill="rgba(20,20,16,.14)" />
      {type === 'shiba' ? <ShibaBase happy={happy} /> : <ChickBase happy={happy} />}
      <Haircut type={type} haircut={haircut} />
      <Outfit type={type} outfit={outfit} />
    </svg>
  );
}
