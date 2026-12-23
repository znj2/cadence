import type { CompanionType } from '../types';

interface CompanionArtProps {
  type: CompanionType;
  outfit: string | null;
  haircut: string | null;
  mood?: 'idle' | 'happy';
  className?: string;
}

const INK = '#3A2B22';

function starPoints(cx: number, cy: number, outer: number, inner: number): string {
  const points: string[] = [];
  for (let index = 0; index < 10; index += 1) {
    const radius = index % 2 === 0 ? outer : inner;
    const angle = -Math.PI / 2 + (index * Math.PI) / 5;
    points.push(`${(cx + Math.cos(angle) * radius).toFixed(1)},${(cy + Math.sin(angle) * radius).toFixed(1)}`);
  }
  return points.join(' ');
}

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

  if (haircut === 'bob') {
    return (
      <g stroke={INK} strokeWidth="3" strokeLinejoin="round" strokeLinecap="round">
        {isShiba ? (
          <path
            d="M64 100 C62 74 82 56 110 56 C138 56 158 74 156 100 C146 92 136 88 124 88 C118 82 102 82 96 88 C84 88 74 92 64 100 Z"
            fill={fill}
          />
        ) : (
          <path
            d="M80 106 C76 84 90 68 110 66 C130 68 144 84 140 106 C130 98 120 95 110 95 C100 95 90 98 80 106 Z"
            fill={fill}
          />
        )}
      </g>
    );
  }

  if (haircut === 'spiky') {
    return (
      <g stroke={INK} strokeWidth="3" strokeLinejoin="round" strokeLinecap="round">
        {isShiba ? (
          <path
            d="M68 94 L62 66 L82 74 L80 50 L98 66 L106 44 L118 64 L132 48 L136 72 L154 64 L150 94 C140 84 128 80 110 80 C92 80 78 84 68 94 Z"
            fill={fill}
          />
        ) : (
          <path
            d="M84 100 L80 78 L94 84 L96 64 L108 80 L114 60 L124 80 L136 68 L134 86 L142 84 L136 100 C126 92 118 90 110 90 C102 90 92 92 84 100 Z"
            fill={fill}
          />
        )}
      </g>
    );
  }

  if (haircut === 'ponytail') {
    return (
      <g stroke={INK} strokeWidth="3" strokeLinejoin="round" strokeLinecap="round">
        {isShiba ? (
          <>
            <path d="M152 82 C176 78 184 108 172 132 C168 112 160 100 146 94 Z" fill={fill} />
            <path
              d="M66 96 C64 72 84 56 110 56 C136 56 156 72 154 96 C144 86 132 82 110 82 C88 82 76 86 66 96 Z"
              fill={fill}
            />
            <circle cx="152" cy="87" r="5" fill="#C94F4F" strokeWidth="2.4" />
          </>
        ) : (
          <>
            <path d="M138 80 C160 78 168 104 158 128 C154 108 146 98 134 92 Z" fill={fill} />
            <path
              d="M82 102 C80 82 92 68 110 68 C130 68 142 82 140 102 C130 94 120 92 110 92 C100 92 90 94 82 102 Z"
              fill={fill}
            />
            <circle cx="139" cy="86" r="4.6" fill="#C94F4F" strokeWidth="2.4" />
          </>
        )}
      </g>
    );
  }

  if (haircut === 'braids') {
    return (
      <g stroke={INK} strokeWidth="3" strokeLinejoin="round" strokeLinecap="round">
        {isShiba ? (
          <>
            <path
              d="M66 96 C64 72 84 56 110 56 C136 56 156 72 154 96 C144 86 132 82 110 82 C88 82 76 86 66 96 Z"
              fill={fill}
            />
            <circle cx="64" cy="101" r="9" fill={fill} />
            <circle cx="61" cy="114" r="8" fill={fill} />
            <circle cx="59" cy="126" r="6" fill={fill} />
            <circle cx="156" cy="101" r="9" fill={fill} />
            <circle cx="159" cy="114" r="8" fill={fill} />
            <circle cx="161" cy="126" r="6" fill={fill} />
            <circle cx="63" cy="95" r="4" fill="#C94F4F" strokeWidth="2.2" />
            <circle cx="157" cy="95" r="4" fill="#C94F4F" strokeWidth="2.2" />
          </>
        ) : (
          <>
            <path
              d="M82 102 C80 82 92 68 110 68 C130 68 142 82 140 102 C130 94 120 92 110 92 C100 92 90 94 82 102 Z"
              fill={fill}
            />
            <circle cx="78" cy="104" r="8" fill={fill} />
            <circle cx="75" cy="115" r="7" fill={fill} />
            <circle cx="73" cy="125" r="5" fill={fill} />
            <circle cx="142" cy="104" r="8" fill={fill} />
            <circle cx="145" cy="115" r="7" fill={fill} />
            <circle cx="147" cy="125" r="5" fill={fill} />
            <circle cx="78" cy="96" r="3.6" fill="#C94F4F" strokeWidth="2.2" />
            <circle cx="142" cy="96" r="3.6" fill="#C94F4F" strokeWidth="2.2" />
          </>
        )}
      </g>
    );
  }

  if (haircut === 'royal-crown') {
    const crown = (
      <g>
        <path d="M84 58 L78 30 L96 44 L110 22 L124 44 L142 30 L136 58 Z" fill="#E3C27A" />
        <path d="M84 52 L136 52 L136 59 Q110 63 84 59 Z" fill="#D4A64A" strokeWidth="2.4" />
        <circle cx="78" cy="29" r="4" fill="#F3D77A" strokeWidth="2.2" />
        <circle cx="110" cy="21" r="4.4" fill="#F3D77A" strokeWidth="2.2" />
        <circle cx="142" cy="29" r="4" fill="#F3D77A" strokeWidth="2.2" />
        <circle cx="110" cy="56" r="4" fill="#B44A55" stroke="none" />
        <circle cx="96" cy="56" r="2.6" fill="#5C8D96" stroke="none" />
        <circle cx="124" cy="56" r="2.6" fill="#5C8D96" stroke="none" />
      </g>
    );
    return (
      <g stroke={INK} strokeWidth="3" strokeLinejoin="round" strokeLinecap="round">
        {isShiba ? crown : <g transform="translate(6 32) scale(0.88)">{crown}</g>}
      </g>
    );
  }

  if (haircut === 'star-halo') {
    return (
      <g stroke={INK} strokeWidth="3" strokeLinejoin="round" strokeLinecap="round">
        {isShiba ? (
          <>
            <ellipse cx="110" cy="46" rx="34" ry="8" fill="none" stroke="#E8C55E" strokeWidth="5" />
            <polygon points={starPoints(110, 24, 11, 4.6)} fill="#F3D77A" strokeWidth="2.4" />
          </>
        ) : (
          <>
            <ellipse cx="110" cy="68" rx="32" ry="7.5" fill="none" stroke="#E8C55E" strokeWidth="5" />
            <polygon points={starPoints(110, 46, 10, 4.2)} fill="#F3D77A" strokeWidth="2.4" />
          </>
        )}
      </g>
    );
  }

  if (haircut === 'dragon-horns') {
    return (
      <g stroke={INK} strokeWidth="3" strokeLinejoin="round" strokeLinecap="round">
        {isShiba ? (
          <>
            <path d="M80 66 C72 50 72 34 82 18 C88 34 94 48 100 62 Z" fill="#8E4A3A" />
            <path d="M140 66 C148 50 148 34 138 18 C132 34 126 48 120 62 Z" fill="#8E4A3A" />
            <path d="M82 18 C82 14 86 12 88 15 C86 20 86 24 88 28 C84 26 82 22 82 18 Z" fill="#F0A34A" strokeWidth="2.2" />
            <path d="M138 18 C138 14 134 12 132 15 C134 20 134 24 132 28 C136 26 138 22 138 18 Z" fill="#F0A34A" strokeWidth="2.2" />
            <path d="M80 44 L88 48 M140 44 L132 48" fill="none" stroke="#C9744C" strokeWidth="2.4" />
          </>
        ) : (
          <>
            <path d="M88 88 C82 76 82 64 88 52 C94 64 98 76 102 86 Z" fill="#8E4A3A" />
            <path d="M132 88 C138 76 138 64 132 52 C126 64 122 76 118 86 Z" fill="#8E4A3A" />
            <path d="M88 52 C88 48 92 47 94 50 C92 54 92 58 94 62 C90 60 88 56 88 52 Z" fill="#F0A34A" strokeWidth="2.2" />
            <path d="M132 52 C132 48 128 47 126 50 C128 54 128 58 126 62 C130 60 132 56 132 52 Z" fill="#F0A34A" strokeWidth="2.2" />
            <path d="M87 72 L94 75 M133 72 L126 75" fill="none" stroke="#C9744C" strokeWidth="2.4" />
          </>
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

  if (outfit === 'denim') {
    return (
      <g stroke={INK} strokeWidth="3" strokeLinejoin="round" strokeLinecap="round">
        <path d="M70 150 C84 140 136 140 150 150 L156 194 Q110 204 64 194 Z" fill="#5F7EA3" />
        <path d="M88 143 L102 152 L96 161 Z" fill="#4C6A8D" strokeWidth="2.2" />
        <path d="M132 143 L118 152 L124 161 Z" fill="#4C6A8D" strokeWidth="2.2" />
        <path d="M88 143 L110 158 L132 143" fill="none" />
        <path d="M110 158 L110 199" fill="none" stroke="#3E5672" strokeWidth="2.4" />
        <path d="M78 170 L96 174 L94 185 L78 181 Z" fill="#52708F" strokeWidth="2.2" />
        <path d="M142 170 L124 174 L126 185 L142 181 Z" fill="#52708F" strokeWidth="2.2" />
        <path d="M66 191 Q110 200 154 191" fill="none" stroke="#3E5672" strokeWidth="2.2" />
        <circle cx="110" cy="169" r="2.3" fill="#F3EEE4" stroke="none" />
        <circle cx="110" cy="181" r="2.3" fill="#F3EEE4" stroke="none" />
        <circle cx="110" cy="193" r="2.3" fill="#F3EEE4" stroke="none" />
      </g>
    );
  }

  if (outfit === 'tracksuit') {
    return (
      <g stroke={INK} strokeWidth="3" strokeLinejoin="round" strokeLinecap="round">
        <path d="M70 150 C84 140 136 140 150 150 L156 194 Q110 204 64 194 Z" fill="#34516B" />
        <path d="M80 146 C74 160 70 178 68 194 M87 147 C81 162 78 178 76 195" fill="none" stroke="#F3EEE4" strokeWidth="2.6" />
        <path d="M140 146 C146 160 150 178 152 194 M133 147 C139 162 142 178 144 195" fill="none" stroke="#F3EEE4" strokeWidth="2.6" />
        <path d="M110 148 L110 200" fill="none" stroke="#DDE6EE" strokeWidth="2.2" />
        <path d="M100 143 Q110 152 120 143" fill="none" />
        <path d="M66 191 Q110 200 154 191" fill="none" stroke="#26405A" strokeWidth="2.2" />
      </g>
    );
  }

  if (outfit === 'sweater') {
    return (
      <g stroke={INK} strokeWidth="3" strokeLinejoin="round" strokeLinecap="round">
        <path d="M70 150 C84 140 136 140 150 150 L156 194 Q110 204 64 194 Z" fill="#D8C3A0" />
        <path d="M92 143 L110 161 L128 143" fill="none" />
        <path d="M96 167 L96 187 M110 169 L110 189 M124 167 L124 187" fill="none" stroke="#BFA680" strokeWidth="2.2" />
        <path d="M79 157 C75 169 73 180 72 191 M141 157 C145 169 147 180 148 191" fill="none" stroke="#BFA680" strokeWidth="2.2" />
        <path d="M66 190 Q110 199 154 190" fill="none" stroke="#BFA680" strokeWidth="3" />
      </g>
    );
  }

  if (outfit === 'trench') {
    return (
      <g stroke={INK} strokeWidth="3" strokeLinejoin="round" strokeLinecap="round">
        <path d="M70 150 C84 140 136 140 150 150 L156 194 Q110 204 64 194 Z" fill="#B49564" />
        <path d="M86 144 L106 158 L98 171 Z" fill="#A38554" strokeWidth="2.2" />
        <path d="M134 144 L114 158 L122 171 Z" fill="#A38554" strokeWidth="2.2" />
        <path d="M94 143 L110 154 L126 143" fill="none" />
        <path d="M68 176 Q110 184 152 176 L153 186 Q110 194 67 186 Z" fill="#9A7C4C" strokeWidth="2.2" />
        <rect x="103" y="178" width="14" height="10" rx="2" fill="#E3C27A" strokeWidth="2.2" />
        <circle cx="96" cy="161" r="2.3" fill="#F3EEE4" stroke="none" />
        <circle cx="124" cy="161" r="2.3" fill="#F3EEE4" stroke="none" />
      </g>
    );
  }

  if (outfit === 'royal-cape') {
    return (
      <g stroke={INK} strokeWidth="3" strokeLinejoin="round" strokeLinecap="round">
        <path d="M76 146 C58 154 50 176 48 198 Q110 210 172 198 C170 176 162 154 144 146 C128 140 92 140 76 146 Z" fill="#8E3B46" />
        <path d="M51 193 Q110 205 169 193" fill="none" stroke="#E3C27A" strokeWidth="4.5" />
        <path d="M88 143 Q110 154 132 143 L128 158 Q110 166 92 158 Z" fill="#E3C27A" strokeWidth="2.4" />
        <circle cx="110" cy="155" r="4.5" fill="#B44A55" strokeWidth="2.4" />
        <path d="M110 160 L110 198" fill="none" stroke="#6E2B34" strokeWidth="2.4" />
      </g>
    );
  }

  if (outfit === 'starlight-cloak') {
    return (
      <g stroke={INK} strokeWidth="3" strokeLinejoin="round" strokeLinecap="round">
        <path d="M76 146 C58 154 50 176 48 198 Q110 210 172 198 C170 176 162 154 144 146 C128 140 92 140 76 146 Z" fill="#39406E" />
        <path d="M51 193 Q110 205 169 193" fill="none" stroke="#E8D9A0" strokeWidth="4" />
        <path d="M88 143 Q110 154 132 143 L128 158 Q110 166 92 158 Z" fill="#E8D9A0" strokeWidth="2.4" />
        <polygon points={starPoints(110, 176, 11, 4.6)} fill="#F3E6B0" strokeWidth="2.2" />
        <circle cx="80" cy="170" r="2.4" fill="#F3E6B0" stroke="none" />
        <circle cx="142" cy="166" r="2.4" fill="#F3E6B0" stroke="none" />
        <circle cx="70" cy="188" r="2" fill="#F3E6B0" stroke="none" />
        <circle cx="150" cy="186" r="2" fill="#F3E6B0" stroke="none" />
        <circle cx="94" cy="190" r="1.8" fill="#F3E6B0" stroke="none" />
        <circle cx="128" cy="192" r="1.8" fill="#F3E6B0" stroke="none" />
      </g>
    );
  }

  if (outfit === 'golden-armor') {
    return (
      <g stroke={INK} strokeWidth="3" strokeLinejoin="round" strokeLinecap="round">
        <path d="M72 150 C86 141 134 141 148 150 L154 192 Q110 202 66 192 Z" fill="#D9AE55" />
        <path d="M84 152 Q110 162 136 152" fill="none" stroke="#F3E2B0" strokeWidth="2.4" />
        <path d="M110 158 L110 198" fill="none" stroke="#A8812F" strokeWidth="2.4" />
        <path d="M82 164 Q96 170 100 190 M138 164 Q124 170 120 190" fill="none" stroke="#A8812F" strokeWidth="2.2" />
        <ellipse cx="68" cy="154" rx="10" ry="7" fill="#E3C27A" />
        <ellipse cx="152" cy="154" rx="10" ry="7" fill="#E3C27A" />
        <circle cx="110" cy="170" r="5" fill="#5C8D96" strokeWidth="2.4" />
        <path d="M68 190 Q110 200 152 190" fill="none" stroke="#F3E2B0" strokeWidth="2.6" />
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
