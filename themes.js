/* Pour's themes and liquid colors.
 *
 * A theme bundles the whole look into one choice: the glass, what stands under
 * the bottles, the stopper, the liquid colors and what drifts through the air.
 * The scenery behind it all is at the end of shared.css (set by data-look).
 * Light/dark is chosen separately and applies on top of any theme.
 *
 * To recolor a theme, change it here. To redraw a shelf, stopper or bottle
 * shape, see art.js. After changing liquid colors run `node --test`: it checks
 * that all twelve stay easy to tell apart.
 */
(function (root) {
  'use strict';

  // ---------- Liquid colors ----------
  // Twelve per palette, in the order levels introduce them. The same place holds
  // roughly the same color in each (red, sky, yellow...), so changing theme in the
  // middle of a level doesn't scramble it.
  const NAMES = ['Red', 'Sky', 'Yellow', 'Green', 'Lavender', 'Orange', 'Navy', 'Pink', 'Forest', 'Brown', 'Berry', 'Cream'];
  const PALETTES = [
    { id: 'classic', name: 'Classic', colors: '#d43b38 #85bfd5 #e5cb58 #7fa249 #a889d3 #ef9742 #3d4d8c #ef9fb5 #2f5d52 #895d3c #9d3f6b #a7a29a', last: 'Stone' },
    { id: 'garden', name: 'Garden', colors: '#d6443e #7ac0e1 #f2cc4a #7eb14b #b284ce #f08b40 #375eb1 #f6a9bd #2d6a45 #8a5a34 #a63b72 #f8ecd6' },
    { id: 'candy', name: 'Candy', colors: '#e6345d #49b4df #ffd140 #5cc08a #9973da #ff943d #324fbe #fd9ec3 #1c7b70 #7d3f28 #b52a95 #fffef9' },
    { id: 'cabin', name: 'Autumn', colors: '#ad2f1c #8fb8bd #eec14c #899937 #8d6a9b #e86f06 #36516a #edab97 #34523a #6d4715 #7d2440 #eae8fc', last: 'Frost' },
    { id: 'winter', name: 'Winter Berry', colors: '#bb3e5c #5cb0e6 #f1da8b #5da890 #a69be6 #df956b #2b4f96 #ed99c2 #246067 #6b5966 #7f3296 #ffe8f0' },
    { id: 'zen', name: 'River Stone', colors: '#c6442f #90b9c4 #d5ab35 #8fa06f #a68eba #df8c58 #435879 #e8b0b1 #376150 #70503c #8c425f #c5eecb', last: 'Jade' },
    { id: 'neon', name: 'Neon', colors: '#fc2260 #28ceee #fed826 #2de06a #a874f8 #fa8a22 #195ee5 #fd9bd8 #088a7a #b5521f #d015a9 #e4effe', last: 'White' },
    // Chosen to stay apart with the common types of color blindness.
    { id: 'contrast', name: 'High Contrast', colors: '#dd431e #4a9edb #f4f342 #331885 #797a7a #5d2006 #f9c7aa #085043 #b015bd #b797aa #91d6f9 #f09909',
      names: ['Red', 'Blue', 'Yellow', 'Indigo', 'Gray', 'Brown', 'Peach', 'Deep green', 'Magenta', 'Mauve', 'Pale blue', 'Amber'] },
  ].map((p) => {
    const names = p.names || NAMES.slice(0, 11).concat(p.last || 'Cream');
    return { id: p.id, name: p.name, colors: p.colors.split(' '), names };
  });
  const MATCH = 'theme';         // saved when the liquid colors follow the theme

  // ---------- Themes ----------
  // shape:  neck (half its width), shoulder and collar heights (parts of the bottle's
  //         height), base (how round the bottom is) and square (how boxy the shoulder is)
  // glass:  the tint you see through, at the top and the bottom
  // edge:   the outline; rim: the bright line just inside it; lip: the ring at the mouth
  // shelf:  [top back, top front, edge top, edge bottom, line]
  const LOOKS = [
    {
      id: 'twilight', name: 'Twilight', description: 'Luminous glass on satin stone', opticalGlass: true,
      shape: { neck: 0.28, shoulder: 0.79, collar: 0.885, base: 0.62, square: 0.20 },
      shelfKind: 'satin', stopper: 'cork', piece: 'star', mote: 'dot',
      pieces: ['#b8ddce', '#f0b57e', '#c9a1dd', '#85c2d1', '#f3eee5'],
      light: {
        glass: ['rgba(238,252,252,.09)', 'rgba(176,211,214,.15)'], edge: '#527b89', rim: 'rgba(255,255,255,.86)', spec: 0.82, lip: ['#759ba6', '#f3f8f5'],
        shelf: ['#b7c9c9', '#e0e9e4', '#a6bdbd', '#748c92', '#537780'], shadow: 'rgba(37,65,77,.28)', hidden: '#46505d', mark: '#f0eee5', motes: '#749a9a',
      },
      dark: {
        glass: ['rgba(181,226,232,.045)', 'rgba(132,192,204,.095)'], edge: '#91c4d1', rim: 'rgba(232,250,255,.55)', spec: 0.78, lip: ['#436b7c', '#c9e9ec'],
        shelf: ['#192c37', '#344d56', '#29434c', '#14252f', '#719d9e'], shadow: 'rgba(0,0,0,.58)', hidden: '#10131e', mark: '#e8e2d8', motes: '#b8ddce',
      },
    },
    {
      id: 'classic', name: 'Classic Paper', description: 'Clear glass and corks on linen',
      shape: { neck: 0.29, shoulder: 0.79, collar: 0.885, base: 0.62, square: 0.15 },
      shelfKind: 'linen', stopper: 'cork', piece: 'flower', mote: 'dot',
      pieces: ['#df8768', '#a497c0', '#eba65d', '#c5688b', '#87a0b3', '#f2c9a0'],
      light: {
        glass: ['rgba(240,248,248,.35)', 'rgba(206,226,226,.45)'], edge: '#5f8fa6', rim: 'rgba(255,255,255,.9)', spec: 0.85, lip: ['#8db4c6', '#f2fafc'],
        shelf: ['#e9d9bf', '#fbf3e4', '#f2e4cc', '#cdb491', '#b99c74'], shadow: 'rgba(84,60,30,.34)', hidden: '#57504a', mark: '#e6dbc9', motes: '#b99f78',
      },
      dark: {
        glass: ['rgba(206,230,236,.06)', 'rgba(160,200,212,.14)'], edge: '#86b6cc', rim: 'rgba(225,242,255,.32)', spec: 0.5, lip: ['#4f7f96', '#c2dfec'],
        shelf: ['#3a3029', '#5b4c3f', '#4d4036', '#2b231d', '#7d6a54'], shadow: 'rgba(0,0,0,.6)', hidden: '#100e0d', mark: '#9c9080', motes: '#c9b592',
      },
    },
    {
      id: 'garden', name: 'Garden', description: 'Green glass on a mossy ledge',
      shape: { neck: 0.31, shoulder: 0.75, collar: 0.885, base: 0.8, square: 0.05 },
      shelfKind: 'moss', stopper: 'daisy', piece: 'leaf', mote: 'dot',
      pieces: ['#8fb26a', '#f2a2b4', '#f0c24f', '#a9c787', '#fffaf0', '#c98ad6'],
      light: {
        glass: ['rgba(226,242,210,.4)', 'rgba(176,212,158,.5)'], edge: '#5c8a4e', rim: 'rgba(250,255,240,.85)', spec: 0.8, lip: ['#86b074', '#eaf6de'],
        shelf: ['#7d9c58', '#a3bf76', '#a58a66', '#7a6245', '#6f8f4c'], shadow: 'rgba(38,58,22,.42)', hidden: '#454a38', mark: '#dde6c8', motes: '#9fb06c',
      },
      dark: {
        glass: ['rgba(170,216,150,.08)', 'rgba(120,176,104,.18)'], edge: '#86b874', rim: 'rgba(220,245,205,.3)', spec: 0.45, lip: ['#4f7d45', '#c4e0b2'],
        shelf: ['#34492a', '#4c6a3a', '#5a4a36', '#33291d', '#5d7f45'], shadow: 'rgba(0,0,0,.6)', hidden: '#0e120b', mark: '#93a083', motes: '#c0ce8d',
      },
    },
    {
      id: 'candy', name: 'Candy Shop', description: 'Syrup jars and lollipops on icing', tall: true,
      shape: { neck: 0.35, shoulder: 0.82, collar: 0.895, base: 0.42, square: 0.55 },
      shelfKind: 'icing', stopper: 'lollipop', piece: 'sprinkle', mote: 'sprinkle',
      pieces: ['#e2496f', '#3aa6d0', '#f29a2e', '#7d5cc6', '#2fa27a', '#f5a3b8'],
      light: {
        glass: ['rgba(255,246,250,.5)', 'rgba(250,220,232,.5)'], edge: '#c36f8f', rim: 'rgba(255,255,255,.95)', spec: 0.95, lip: ['#e59ab3', '#fff3f7'],
        shelf: ['#f3b9cb', '#fde3ea', '#fbd3de', '#d99a6c', '#e796ae'], shadow: 'rgba(140,50,80,.3)', hidden: '#5b3f4a', mark: '#fbdfe8', motes: '#e9a5b9',
      },
      dark: {
        glass: ['rgba(255,214,230,.07)', 'rgba(236,160,188,.15)'], edge: '#d793ab', rim: 'rgba(255,230,240,.34)', spec: 0.55, lip: ['#9c5a72', '#f6d3df'],
        shelf: ['#6c3e50', '#93586d', '#83495e', '#4a2e22', '#a8657c'], shadow: 'rgba(0,0,0,.55)', hidden: '#150c10', mark: '#b98b9b', motes: '#d99bb0',
      },
    },
    {
      id: 'cabin', name: 'Woodland Cabin', description: 'Apothecary glass and acorns on wood',
      shape: { neck: 0.25, shoulder: 0.8, collar: 0.875, base: 0.34, square: 0.85 },
      shelfKind: 'wood', stopper: 'acorn', piece: 'maple', mote: 'dot',
      pieces: ['#b23a22', '#f2b63c', '#dd5f26', '#c98a4b', '#9c2f22', '#f39a3a'],
      light: {
        glass: ['rgba(250,232,200,.45)', 'rgba(226,190,136,.5)'], edge: '#8a6238', rim: 'rgba(255,248,230,.8)', spec: 0.75, lip: ['#b98d5a', '#f8e8cc'],
        shelf: ['#a97447', '#c98f5c', '#b67c4a', '#7a4e2b', '#8d5c34'], shadow: 'rgba(62,34,12,.42)', hidden: '#4a3a2c', mark: '#ecd9ba', motes: '#c9a06a',
      },
      dark: {
        glass: ['rgba(240,196,130,.1)', 'rgba(200,146,80,.2)'], edge: '#c39a66', rim: 'rgba(255,232,196,.3)', spec: 0.45, lip: ['#805a33', '#ecd0a4'],
        shelf: ['#4b3120', '#6f4a30', '#5d3d27', '#2e1d12', '#86603f'], shadow: 'rgba(0,0,0,.6)', hidden: '#120c07', mark: '#a38d70', motes: '#c4a47a',
      },
    },
    {
      id: 'winter', name: 'Winter Frost', description: 'Frosted glass on snow and ice',
      shape: { neck: 0.29, shoulder: 0.76, collar: 0.88, base: 0.7, square: 0.1 },
      shelfKind: 'ice', stopper: 'crystal', piece: 'snow', mote: 'snow',
      pieces: ['#ffffff', '#a9cfe0', '#7fb0c9', '#cfe6f1', '#e6e3f7'],
      light: {
        glass: ['rgba(246,251,253,.6)', 'rgba(204,226,238,.6)'], edge: '#5f93b0', rim: 'rgba(255,255,255,.95)', spec: 0.9, lip: ['#9cc3d6', '#ffffff'],
        shelf: ['#dcebf3', '#ffffff', '#c4dfec', '#8fb9cf', '#79a7bf'], shadow: 'rgba(36,74,100,.32)', hidden: '#43525e', mark: '#dcebf3', motes: '#9cc0d2',
      },
      dark: {
        glass: ['rgba(214,236,248,.1)', 'rgba(160,202,224,.2)'], edge: '#97c4dc', rim: 'rgba(235,248,255,.42)', spec: 0.55, lip: ['#5c8ba3', '#e2f2fa'],
        shelf: ['#5d7c8e', '#a9c6d5', '#45687c', '#213642', '#7fa6ba'], shadow: 'rgba(0,8,16,.6)', hidden: '#0c1216', mark: '#93a8b4', motes: '#dbe9f2',
      },
    },
    {
      id: 'zen', name: 'Zen Stone', description: 'Porcelain rims and pebbles on sand',
      shape: { neck: 0.27, shoulder: 0.73, collar: 0.89, base: 0.95, square: 0 },
      shelfKind: 'sand', stopper: 'pebble', piece: 'petal', mote: 'dot',
      pieces: ['#f3c6cf', '#e7a9b8', '#fbeee6', '#f7dcd2', '#b9a888', '#9cb8a6'],
      light: {
        glass: ['rgba(252,250,244,.5)', 'rgba(226,224,210,.5)'], edge: '#857c69', rim: 'rgba(255,255,255,.8)', spec: 0.6, lip: ['#d8d0bd', '#fffdf8'],
        shelf: ['#e3d6ba', '#f4ebd6', '#b3ab9b', '#817a6c', '#cdbd99'], shadow: 'rgba(70,58,36,.32)', hidden: '#4d4a43', mark: '#e6dfce', motes: '#b9a888',
      },
      dark: {
        glass: ['rgba(236,230,214,.07)', 'rgba(190,184,166,.14)'], edge: '#b3a991', rim: 'rgba(255,250,236,.26)', spec: 0.35, lip: ['#8d8470', '#efe7d4'],
        shelf: ['#4b4538', '#6a6250', '#4a4740', '#25231f', '#857a62'], shadow: 'rgba(0,0,0,.6)', hidden: '#0f0e0c', mark: '#9a917f', motes: '#e3d6b6',
      },
    },
    {
      id: 'neon', name: 'Neon', description: 'Dark glass and glowing liquid', glow: true,
      shape: { neck: 0.28, shoulder: 0.8, collar: 0.885, base: 0.5, square: 0.3 },
      shelfKind: 'tube', stopper: 'orb', piece: 'star', mote: 'spark',
      pieces: ['#ff3d9a', '#1fc8e3', '#a855f7', '#f5b70f', '#2fd36b', '#ff7a2f'],
      light: {
        glass: ['rgba(48,38,92,.9)', 'rgba(34,26,72,.94)'], edge: '#7b4be0', rim: 'rgba(214,196,255,.45)', spec: 0.5, lip: ['#6a3fd0', '#d9c9ff'],
        shelf: ['#3a2f70', '#54469a', '#2c2359', '#1a1438', '#ff3d9a'], shadow: 'rgba(40,20,90,.5)', hidden: '#0d0a1c', mark: '#a697e0', motes: '#a855f7',
      },
      dark: {
        glass: ['rgba(30,22,64,.72)', 'rgba(20,14,46,.82)'], edge: '#35d6f2', rim: 'rgba(180,240,255,.35)', spec: 0.42, lip: ['#1f9fc0', '#d4f8ff'],
        shelf: ['#17112f', '#2b2157', '#1a1438', '#0a0718', '#ff3d9a'], shadow: 'rgba(0,0,0,.7)', hidden: '#04030a', mark: '#8d7fd0', motes: '#9fe8ff',
      },
    },
  ];

  // One Garden theme replaces the old Garden Glass comparison. Keep the
  // original Garden bottle profile and palette, with polished optical glass.
  const garden = LOOKS.find((l) => l.id === 'garden');
  garden.polished = true;
  garden.description = 'Clear glass and living moss on walnut';
  garden.light = { ...garden.light, glass: ['rgba(241,248,222,.065)', 'rgba(178,205,157,.12)'], edge: '#62784f', rim: 'rgba(255,255,240,.92)', spec: .92, lip: ['#74835d', '#f4f8dd'] };
  garden.dark = { ...garden.dark, glass: ['rgba(225,247,215,.06)', 'rgba(146,186,125,.10)'], edge: '#92b17b', rim: 'rgba(242,255,226,.88)', spec: .96, lip: ['#60774f', '#e8f5cc'] };

  // Woodland Cabin's glass is just as clear, with a warm edge.
  const cabin = LOOKS.find((l) => l.id === 'cabin');
  cabin.polished = true;
  cabin.glint = '255,240,220';          // the light on the glass in dark mode
  cabin.description = 'Clear glass, twine and acorns on walnut';
  cabin.light = { ...cabin.light, glass: ['rgba(255,246,230,.07)', 'rgba(214,180,136,.13)'], edge: '#7b5c3c', rim: 'rgba(255,250,238,.92)', spec: .92, lip: ['#96754f', '#fbf0dc'] };
  cabin.dark = { ...cabin.dark, glass: ['rgba(255,236,206,.05)', 'rgba(196,152,100,.10)'], edge: '#c0a07a', rim: 'rgba(255,240,216,.88)', spec: .92, lip: ['#7b5f42', '#f4e2c6'] };

  // Winter Frost: clear, cold glass with ice ferns, snow on the rim and an icy ledge.
  const winter = LOOKS.find((l) => l.id === 'winter');
  winter.polished = true;
  winter.description = 'Frosted glass on snow and ice';
  winter.light = { ...winter.light, glass: ['rgba(246,250,253,.24)', 'rgba(238,245,249,.24)'], edge: '#4f7898', rim: 'rgba(255,255,255,.95)', spec: .95, motes: '#ffffff', shadow: 'rgba(38,92,142,.24)' };
  winter.dark = { ...winter.dark, glass: ['rgba(206,232,250,.05)', 'rgba(130,180,215,.10)'], edge: '#9cc6e2', rim: 'rgba(235,248,255,.9)', spec: .95, shadow: 'rgba(6,34,62,.42)' };

  // Classic Paper: plain clear glass and natural corks on linen, against handmade paper.
  const classic = LOOKS.find((l) => l.id === 'classic');
  classic.polished = true;
  classic.glint = '255,248,238';
  classic.darkShelf = '#a3958a';
  classic.shape = { ...classic.shape, shoulder: 0.785, square: 0.35, base: 0.52 };
  classic.light = { ...classic.light, glass: ['rgba(255,252,246,.07)', 'rgba(224,214,200,.11)'], edge: '#77695a', rim: 'rgba(255,253,248,.92)', spec: .92, lip: ['#a89a88', '#fbf6ee'], shadow: 'rgba(76,58,38,.24)' };
  classic.dark = { ...classic.dark, glass: ['rgba(255,248,238,.045)', 'rgba(186,170,150,.09)'], edge: '#c2b4a2', rim: 'rgba(255,248,236,.88)', spec: .92, lip: ['#75695c', '#eee4d6'] };

  // Candy Shop: clear jars with a candy twist, on a frosted biscuit. All the colors of the rainbow, none in charge.
  const candy = LOOKS.find((l) => l.id === 'candy');
  candy.polished = true;
  candy.glint = '255,250,244';
  candy.description = 'Candy jars and lollipops on iced biscuit';
  candy.pieces = ['#e8364f', '#ff8a1f', '#ffcb1f', '#4db848', '#2b9fe0', '#8a52cf'];
  candy.light = { ...candy.light, glass: ['rgba(255,252,246,.07)', 'rgba(232,214,194,.11)'], edge: '#80695a', rim: 'rgba(255,253,248,.92)', spec: .92, lip: ['#b39c8a', '#fffaf2'], shadow: 'rgba(112,72,34,.26)', mark: '#f6e4d0', hidden: '#574840', motes: '#f0b45c' };
  candy.dark = { ...candy.dark, glass: ['rgba(240,244,255,.05)', 'rgba(150,160,205,.09)'], edge: '#b9bcd6', rim: 'rgba(246,248,255,.88)', spec: .92, lip: ['#6c7096', '#eceefa'], shadow: 'rgba(3,6,28,.55)', mark: '#a9add0', hidden: '#090c1f', motes: '#ffe2a6' };

  // Zen Stone: clear glass standing in speckled stoneware, on raked sand.
  const zen = LOOKS.find((l) => l.id === 'zen');
  zen.polished = true;
  zen.glint = '255,246,232';
  zen.description = 'Stoneware and pebbles on raked sand';
  zen.light = { ...zen.light, glass: ['rgba(255,250,240,.07)', 'rgba(222,206,180,.12)'], edge: '#7d6a52', rim: 'rgba(255,252,244,.92)', spec: .92, shadow: 'rgba(84,58,30,.24)' };
  zen.dark = { ...zen.dark, glass: ['rgba(255,244,226,.05)', 'rgba(190,170,140,.10)'], edge: '#c4b190', rim: 'rgba(255,246,228,.88)', spec: .92 };

  // Twilight: sea-green glass on satin stone, in the desert under the northern lights.
  const twilight = LOOKS.find((l) => l.id === 'twilight');
  twilight.polished = true;
  twilight.glint = '226,246,250';
  twilight.darkShelf = '#465c86';
  twilight.description = 'Clear glass under a desert aurora';
  twilight.pieces = ['#7df0c8', '#b98cf0', '#8fd0f0', '#f6c9a4', '#fff3da'];
  twilight.shape = { ...twilight.shape, shoulder: 0.785, base: 0.56, square: 0.3 };
  twilight.light = { ...twilight.light, glass: ['rgba(246,250,252,.10)', 'rgba(206,222,226,.14)'], edge: '#4f7078', rim: 'rgba(255,255,255,.92)', spec: .92, lip: ['#7b9aa0', '#f2f9f8'], shadow: 'rgba(58,48,84,.28)', motes: '#ffffff' };
  twilight.dark = { ...twilight.dark, glass: ['rgba(190,226,240,.05)', 'rgba(132,176,206,.09)'], edge: '#8fc4c8', rim: 'rgba(232,250,255,.88)', spec: .92, lip: ['#3f6477', '#cfeeee'], shadow: 'rgba(4,6,28,.52)', motes: '#bfeee0' };

  // Neon: clear glass with a lit tube bent around it, on graphite shelves with a strip of light.
  const neon = LOOKS.find((l) => l.id === 'neon');
  neon.polished = neon.opticalGlass = true;
  neon.glint = '206,232,255';
  neon.description = 'Neon tubes, clear glass and graphite';
  neon.pieces = ['#ff34b0', '#ce40ff', '#606eff', '#18e2ff', '#ffe14a', '#3dff9a'];
  neon.shape = { ...neon.shape, flow: true, shoulder: 0.775, collar: 0.885, neck: 0.29, base: 0.66, square: 0.25 };
  neon.light = { ...neon.light, glass: ['rgba(88,92,128,.20)', 'rgba(104,104,150,.16)'], edge: '#36405e', rim: 'rgba(240,248,255,.9)', spec: .92, lip: ['#5c6788', '#dfeaff'], shadow: 'rgba(28,24,66,.34)', hidden: '#141726', mark: '#9fb4e8', motes: '#8a6cf0' };
  neon.dark = { ...neon.dark, glass: ['rgba(120,160,220,.05)', 'rgba(96,120,200,.09)'], edge: '#6fa6cf', rim: 'rgba(214,240,255,.88)', spec: .92, lip: ['#2e4966', '#bfe4ff'], shadow: 'rgba(0,0,8,.6)', hidden: '#04060f', mark: '#7f9bd6', motes: '#6fdcff' };

  // The optical material is shared; Neon has its own above.
  // Its shoulder flows out of the neck, and the glass itself is nearly invisible: `thin` lowers the tint.
  const thin = (css, k) => css.replace(/([\d.]+)\)$/, (_, a) => `${+(a * k).toFixed(3)})`);
  for (const look of LOOKS) if (!look.glow) {
    look.opticalGlass = true;
    look.shape = { ...look.shape, flow: true };
    if (!look.polished) for (const skin of [look.light, look.dark]) skin.glass = skin.glass.map((g) => thin(g, 0.35));
  }
  cabin.shape = { ...cabin.shape, shoulder: 0.785, base: 0.46, square: 0.6 };
  const lookById = (id) => LOOKS.find((l) => l.id === (id === 'garden-glass' ? 'garden' : id)) || LOOKS.find((l) => l.id === 'classic');
  // The palette to pour with: the player's pick, or the theme's own.
  const paletteFor = (id, look) => PALETTES.find((p) => p.id === (id === MATCH ? (look.id === 'twilight' ? 'winter' : look.id) : id)) || PALETTES[0];

  const api = { LOOKS, PALETTES, MATCH, lookById, paletteFor };
  root.PourThemes = api;
  if (typeof module !== 'undefined') module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
