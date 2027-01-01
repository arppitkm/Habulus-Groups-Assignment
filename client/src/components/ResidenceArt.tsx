import { useId } from 'react';
import type { ReactNode } from 'react';
import type { Amenity, ListingStatus } from '../api/types';

/*
 * The listings table has no image column, so every home is drawn from its own data:
 * the city sets the scene, the title sets the building, and a pool or balcony appears when the home has one.
 * Lit windows mean the home is available. When it is sold, the lights go out.
 */

type Scene = { sky: [string, string, string]; far: string; near: string; ground: string; trees: string; horizon: 'sea' | 'skyline' | 'hills' };
type Kind = 'tower' | 'villa' | 'townhouse' | 'loft' | 'modern';

const scenes: Record<string, Scene> = {
  coast: { sky: ['#3b3a68', '#bf6a7c', '#f7c592'], far: '#8a5f86', near: '#6b5080', ground: '#1f2c3c', trees: '#1a2733', horizon: 'sea' },
  metropolis: { sky: ['#14213c', '#4c6190', '#e9b189'], far: '#77758d', near: '#33446a', ground: '#101a2b', trees: '#16263a', horizon: 'skyline' },
  hills: { sky: ['#5e4468', '#db8862', '#fbe0a8'], far: '#bc7c66', near: '#7c4b58', ground: '#2c222d', trees: '#2a2733', horizon: 'hills' },
  lake: { sky: ['#23505c', '#7fb0b0', '#efe3c4'], far: '#7ea4a2', near: '#3f6c74', ground: '#15333a', trees: '#16343a', horizon: 'hills' },
};
const night: Scene = { sky: ['#1b2827', '#32443f', '#5d6e69'], far: '#42534f', near: '#2e3e3a', ground: '#151f1d', trees: '#1a2624', horizon: 'hills' };

const knownCities: Record<string, keyof typeof scenes> = {
  mumbai: 'coast',
  chennai: 'coast',
  goa: 'coast',
  'new delhi': 'metropolis',
  gurugram: 'metropolis',
  bengaluru: 'hills',
  hyderabad: 'hills',
};
const walls = ['#e9dfcf', '#d9c3a0', '#a4614d', '#f1ece3', '#6f7f8d', '#c9b8a6'];

function hash(text: string) {
  let value = 7;
  for (const char of text) value = (value * 31 + (char.codePointAt(0) ?? 0)) % 1_000_003;
  return value;
}

/** A repeatable random sequence, so a home always looks the same. */
function sequence(seed: number) {
  let state = (seed * 2_654_435_761) % 4_294_967_296;
  return () => {
    state = (state * 1_664_525 + 1_013_904_223) % 4_294_967_296;
    return state / 4_294_967_296;
  };
}

function kindOf(title: string, seed: number): Kind {
  const text = title.toLowerCase();
  if (/loft|warehouse|factory/.test(text)) return 'loft';
  if (/town\s?house|brownstone|classic|terrace/.test(text)) return 'townhouse';
  if (/villa|estate|mansion|mediterranean|manor/.test(text)) return 'villa';
  if (/penthouse|tower|sky|residence|studio|apartment|condo/.test(text)) return 'tower';
  if (/house|home|retreat|cottage|cabin/.test(text)) return 'modern';
  return (['tower', 'villa', 'townhouse', 'loft', 'modern'] as const)[seed % 5] ?? 'modern';
}

interface Props {
  listing: { id: number; title: string; city: string; status: ListingStatus; amenities: Amenity[] };
  /** For frames of any shape: always shows the whole building, and the scenery continues up to the edges. */
  wide?: boolean;
}

export function ResidenceArt({ listing, wide = false }: Props) {
  const uid = useId();
  const city = listing.city.trim().toLowerCase();
  const cityHash = hash(city);
  const sold = listing.status === 'Sold';
  const daylight = scenes[knownCities[city] ?? Object.keys(scenes)[cityHash % 4] ?? 'lake'] ?? night;
  const scene: Scene = sold ? { ...night, horizon: daylight.horizon } : daylight;
  const random = sequence(listing.id + 11);
  const has = (name: string) => listing.amenities.some((amenity) => amenity.name === name);
  const kind = kindOf(listing.title, listing.id);
  const wall = sold ? '#4b5b57' : (walls[Math.floor(random() * walls.length)] ?? '#e9dfcf');
  const draw: Draw = { random, sold, wall, balcony: has('Balcony'), glow: `url(#${uid}glow)` };
  const sunX = 70 + random() * 260;

  return (
    <svg
      // "slice" fills the frame and may crop. "meet" always fits this area, and the CSS lets the rest overflow.
      viewBox={wide ? '44 -36 312 315' : '0 0 400 300'}
      preserveAspectRatio={wide ? 'xMidYMax meet' : 'xMidYMax slice'}
      role="img"
      aria-label={`Illustration of ${listing.title}${sold ? ', sold' : ''}`}
    >
      <defs>
        <linearGradient id={`${uid}sky`} gradientUnits="userSpaceOnUse" x1="0" y1="-60" x2="0" y2="300">
          <stop offset="0" stopColor={scene.sky[0]} />
          <stop offset=".55" stopColor={scene.sky[1]} />
          <stop offset=".85" stopColor={scene.sky[2]} />
        </linearGradient>
        <linearGradient id={`${uid}pool`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={sold ? '#40524f' : '#8fd6d2'} />
          <stop offset="1" stopColor={sold ? '#2a3836' : '#2f8d95'} />
        </linearGradient>
        <linearGradient id={`${uid}shade`} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#0b1420" stopOpacity="0" />
          <stop offset="1" stopColor="#0b1420" stopOpacity=".38" />
        </linearGradient>
        <radialGradient id={`${uid}glow`}>
          <stop offset="0" stopColor="#ffdf9a" stopOpacity=".55" />
          <stop offset="1" stopColor="#ffdf9a" stopOpacity="0" />
        </radialGradient>
      </defs>

      <rect x="-520" y="-400" width="1440" height="700" fill={`url(#${uid}sky)`} />
      <circle cx={sunX} cy={sold ? 62 : 150} r={sold ? 15 : 24} fill={sold ? '#c9d3ce' : '#ffe9bd'} opacity={sold ? 0.75 : 0.9} />
      <g id={`${uid}horizon`}>
        <Horizon scene={scene} random={random} />
      </g>
      {/* Mirrored copies on both sides, so hills and houses line up. They overlap a little, or a thin line would show. */}
      {wide && <use href={`#${uid}horizon`} transform="translate(-78 0) scale(-1 1)" />}
      {wide && <use href={`#${uid}horizon`} transform="translate(878 0) scale(-1 1)" />}
      <rect x="-520" y="238" width="1440" height="62" fill={scene.ground} />
      <Trees scene={scene} city={city} random={random} />
      <g>
        {kind === 'tower' && <Tower {...draw} shade={`url(#${uid}shade)`} />}
        {kind === 'villa' && <Villa {...draw} />}
        {kind === 'townhouse' && <Townhouse {...draw} />}
        {kind === 'loft' && <Loft {...draw} />}
        {kind === 'modern' && <Modern {...draw} />}
      </g>
      {has('Pool') && (
        <g>
          <path d="M96 262h208l34 26H62z" fill={scene.sky[2]} opacity={sold ? 0.16 : 0.35} />
          <path d="M104 265h192l28 20H76z" fill={`url(#${uid}pool)`} />
          {!sold && <path d="M168 270h46M190 276h58M132 279h34" stroke="#ffe6b0" strokeWidth="1.6" strokeLinecap="round" opacity=".75" />}
        </g>
      )}
    </svg>
  );
}

// --- Setting -------------------------------------------------------------------------------------

function Horizon({ scene, random }: { scene: Scene; random: () => number }) {
  if (scene.horizon === 'sea') {
    return (
      <g>
        <rect x="-40" y="196" width="480" height="44" fill={scene.near} />
        <path d="M0 206h120M150 212h90M262 205h138M40 220h80M190 224h130" stroke={scene.sky[2]} strokeWidth="1.5" opacity=".5" />
      </g>
    );
  }

  if (scene.horizon === 'skyline') {
    const layer = (fill: string, base: number, spread: number) => {
      let x = -40;
      const blocks: ReactNode[] = [];
      while (x < 440) {
        const width = 18 + random() * 26;
        const height = base + random() * spread;
        blocks.push(<rect key={x} x={x} y={240 - height} width={width - 2} height={height} fill={fill} />);
        x += width;
      }
      return blocks;
    };
    return (
      <g>
        {layer(scene.far, 50, 90)}
        {layer(scene.near, 24, 56)}
      </g>
    );
  }

  const ridge = (top: number, sway: number) =>
    `M-40 240V${top + random() * sway}Q60 ${top - random() * sway} 120 ${top + random() * sway}T240 ${top + random() * sway}T440 ${top - random() * sway}V240z`;
  return (
    <g>
      <path d={ridge(178, 22)} fill={scene.far} />
      <path d={ridge(206, 16)} fill={scene.near} />
    </g>
  );
}

function Trees({ scene, city, random }: { scene: Scene; city: string; random: () => number }) {
  const palms = scene.horizon === 'sea' || city === 'bengaluru';
  return (
    <g>
      {[26, 58, 346, 378].map((base) => {
        const x = base + random() * 12 - 6;
        const height = 52 + random() * 34;
        const top = 242 - height;
        return palms ? (
          <g key={base} stroke={scene.trees} fill="none" strokeLinecap="round">
            <path d={`M${x} 242Q${x + 4} ${242 - height / 2} ${x + 2} ${top}`} strokeWidth="3.5" />
            <path
              d={`M${x + 2} ${top}q-10-9-22 2M${x + 2} ${top}q-6-14-16-13M${x + 2} ${top}q2-14 12-16M${x + 2} ${top}q12-9 23 1M${x + 2} ${top}q8 2 14 12M${x + 2} ${top}q-10 2-14 13`}
              strokeWidth="3"
            />
          </g>
        ) : (
          <g key={base} fill={scene.trees}>
            <rect x={x - 1.5} y={220} width="3" height="22" />
            <ellipse cx={x} cy={242 - height * 0.55} rx={height * 0.2} ry={height * 0.44} />
          </g>
        );
      })}
    </g>
  );
}

// --- Buildings -----------------------------------------------------------------------------------

interface Draw {
  random: () => number;
  sold: boolean;
  wall: string;
  balcony: boolean;
  glow: string;
}

function Window({ x, y, w, h, random, sold, chance = 0.72 }: { x: number; y: number; w: number; h: number; chance?: number } & Pick<Draw, 'random' | 'sold'>) {
  const lit = random() < chance && !sold;
  return <rect x={x} y={y} width={w} height={h} fill={lit ? '#ffd88c' : sold ? '#22302d' : '#3d4a63'} opacity={lit ? 0.82 + random() * 0.18 : 0.9} />;
}

const grid = (columns: number, rows: number) =>
  Array.from({ length: columns * rows }, (_, i) => ({ column: i % columns, row: Math.floor(i / columns), key: i }));

function Tower({ random, sold, wall, balcony, glow, shade }: Draw & { shade: string }) {
  const windows = { random, sold };
  return (
    <g>
      <rect x="226" y="112" width="58" height="130" fill={sold ? '#394744' : '#4a5a78'} />
      {grid(4, 8).map(({ column, row, key }) => (
        <Window key={key} x={233 + column * 12} y={122 + row * 14} w={7} h={9} chance={0.45} {...windows} />
      ))}
      {!sold && <ellipse cx="184" cy="60" rx="90" ry="50" fill={glow} />}
      <rect x="160" y="30" width="48" height="16" fill={wall} />
      <rect x="183" y="12" width="2.5" height="18" fill={wall} />
      <rect x="148" y="44" width="72" height="18" fill={wall} />
      <rect x="138" y="60" width="92" height="182" fill={wall} />
      <rect x="154" y="48" width="60" height="10" fill={sold ? '#22302d' : '#ffdf9a'} />
      {grid(6, 12).map(({ column, row, key }) => (
        <Window key={key} x={145 + column * 13.5} y={68 + row * 14} w={9.5} h={9} {...windows} />
      ))}
      {balcony && grid(1, 6).map(({ row, key }) => <rect key={key} x="134" y={78 + row * 28} width="100" height="2.6" fill={sold ? '#6a7b76' : '#fbf6ec'} />)}
      <rect x="138" y="60" width="92" height="182" fill={shade} />
    </g>
  );
}

function Villa({ random, sold, wall, balcony, glow }: Draw) {
  const windows = { random, sold, chance: 0.85 };
  const roof = sold ? '#33413d' : '#a3563d';
  const light = sold ? '#22302d' : '#ffd88c';
  return (
    <g>
      {!sold && <ellipse cx="200" cy="196" rx="170" ry="62" fill={glow} />}
      <rect x="78" y="176" width="244" height="66" fill={wall} />
      <path d="M68 178l18-20h228l18 20z" fill={roof} />
      <rect x="146" y="128" width="108" height="114" fill={wall} />
      <path d="M134 131l24-26h84l24 26z" fill={roof} />
      {[160, 190, 220].map((x) => (
        <path key={x} d={`M${x} 166v-16a10 10 0 0 1 20 0v16z`} fill={light} />
      ))}
      {[92, 116, 262, 286].map((x) => (
        <Window key={x} x={x} y={192} w={16} h={28} {...windows} />
      ))}
      <path d="M186 242v-36a14 14 0 0 1 28 0v36z" fill={light} />
      <path d="M200 192v50" stroke={wall} strokeWidth="2" />
      {[158, 174, 222, 238].map((x) => (
        <rect key={x} x={x} y="186" width="4" height="56" fill={sold ? '#6a7b76' : '#fffaf0'} opacity=".85" />
      ))}
      <rect x="150" y="181" width="100" height="5" fill={sold ? '#6a7b76' : '#fffaf0'} />
      {balcony && <path d="M152 170h96M152 181h96M158 170v11M168 170v11M178 170v11M188 170v11M198 170v11M208 170v11M218 170v11M228 170v11M238 170v11" stroke={sold ? '#8a9994' : '#fffaf0'} strokeWidth="1.5" />}
    </g>
  );
}

function Townhouse({ random, sold, wall, balcony, glow }: Draw) {
  const windows = { random, sold, chance: 0.75 };
  const fronts = [
    { x: 92, top: 104, fill: sold ? '#40504c' : '#8d4a3c' },
    { x: 164, top: 88, fill: wall },
    { x: 236, top: 110, fill: sold ? '#3b4a47' : '#5d6a7b' },
  ];
  return (
    <g>
      {!sold && <ellipse cx="200" cy="200" rx="150" ry="56" fill={glow} />}
      {fronts.map(({ x, top, fill }, house) => (
        <g key={x}>
          <rect x={x} y={top} width="72" height={242 - top} fill={fill} />
          <rect x={x - 3} y={top - 6} width="78" height="8" fill={sold ? '#5b6b66' : '#f3ead9'} />
          {grid(3, 3).map(({ column, row, key }) => (
            <Window key={key} x={x + 9 + column * 20} y={top + 14 + row * 31} w={13} h={21} {...windows} />
          ))}
          <rect x={x + 9} y="208" width="15" height="34" fill={sold ? '#22302d' : '#2b2230'} />
          <rect x={x + 5} y="237" width="23" height="5" fill={sold ? '#5b6b66' : '#f3ead9'} />
          <Window x={x + 36} y={212} w={26} h={20} {...windows} />
          {balcony && house === 1 && <path d={`M${x + 4} 150h64M${x + 4} 158h64M${x + 10} 150v8M${x + 20} 150v8M${x + 30} 150v8M${x + 40} 150v8M${x + 50} 150v8M${x + 60} 150v8`} stroke={sold ? '#8a9994' : '#22202c'} strokeWidth="1.6" />}
        </g>
      ))}
    </g>
  );
}

function Loft({ random, sold, balcony, glow }: Draw) {
  const windows = { random, sold, chance: 0.78 };
  const brick = sold ? '#45544f' : '#96503f';
  const frame = sold ? '#1d2927' : '#3a2428';
  return (
    <g>
      {!sold && <ellipse cx="200" cy="180" rx="160" ry="80" fill={glow} />}
      <path d="M252 96v-22h28v22M256 74l10-12 10 12M254 110V96M278 110V96" fill={frame} stroke={frame} strokeWidth="3" />
      <rect x="96" y="108" width="208" height="134" fill={brick} />
      <rect x="90" y="102" width="220" height="8" fill={sold ? '#5b6b66' : '#e3cdb0'} />
      {grid(4, 2).map(({ column, row, key }) => {
        const x = 108 + column * 48;
        const y = 120 + row * 60;
        return (
          <g key={key}>
            <rect x={x} y={y} width="38" height="46" fill={frame} />
            {grid(3, 3).map((pane) => (
              <Window key={pane.key} x={x + 2 + pane.column * 12} y={y + 2 + pane.row * 14.5} w={10} h={12.5} {...windows} />
            ))}
          </g>
        );
      })}
      <path d="M96 173h208" stroke={sold ? '#5b6b66' : '#c98f74'} strokeWidth="2" />
      {balcony && <path d="M152 168h98M152 178h98M156 168v10M168 168v10M180 168v10M192 168v10M204 168v10M216 168v10M228 168v10M240 168v10" stroke={frame} strokeWidth="2" />}
    </g>
  );
}

function Modern({ random, sold, wall, balcony, glow }: Draw) {
  const windows = { random, sold, chance: 0.9 };
  const slab = sold ? '#6a7b76' : '#fbf6ec';
  return (
    <g>
      {!sold && <ellipse cx="200" cy="194" rx="176" ry="66" fill={glow} />}
      <rect x="120" y="186" width="190" height="56" fill={sold ? '#3b4a47' : '#54473f'} />
      {grid(6, 1).map(({ column, key }) => (
        <Window key={key} x={128 + column * 24} y={192} w={21} h={46} {...windows} />
      ))}
      <rect x="276" y="186" width="34" height="56" fill={wall} />
      <rect x="82" y="128" width="176" height="56" fill={wall} />
      <rect x="92" y="136" width="118" height="42" fill={sold ? '#22302d' : '#3a3036'} />
      {grid(5, 1).map(({ column, key }) => (
        <Window key={key} x={94 + column * 23} y={138} w={21} h={38} {...windows} />
      ))}
      <Window x={224} y={146} w={22} h={16} {...windows} />
      <rect x="72" y="121" width="196" height="7" fill={slab} />
      <rect x="72" y="182" width="250" height="6" fill={slab} />
      {balcony && <path d="M74 166v16M74 166h22M82 166v16M90 166v16" stroke={slab} strokeWidth="1.8" />}
      <rect x="98" y="188" width="4" height="54" fill={slab} />
    </g>
  );
}
