// Space engine data. One entry per space; the homepage film, the clickable
// room slider, the product drawer, the project board and the spec sheet all
// read from here. Copy and products come from cal-ergonomics.com (product-series
// API, space pages and /manufactures/ pages, pulled 2026-12-21).
// Coordinates: hotspot points are pixels on the space photo (width x height
// below); camera rectangles are [left, top, width] as fractions of the photo.
// See docs/SPACE-PIPELINE.md before adding a space.
(() => {
const SITE = 'https://cal-ergonomics.com';
const om = slug => `${SITE}/product-series/${slug}/`;
const maker = slug => `${SITE}/manufactures/${slug}/`;
const img = name => `media/products/${name}.webp`;

const products = {
  // OM Seating (Office Master) — cal-ergonomics.com/product-series
  'om5-evolved': {maker:'OM Seating', name:'OM5® evolved', kind:'Task seating', img:img('om5-evolved'), url:om('om5-evolved'), cutout:true,
    text:'OM’s newest flagship: mesh back, refined ergonomics and active nesting for collaborative environments.'},
  'yes': {maker:'OM Seating', name:'Yes Series', kind:'Task & guest seating', img:img('yes'), url:om('yes-series'), cat:'catalogue/index.html#yes/inspect', cutout:true,
    text:'OM’s value-tier contract chair without the value-tier feel. Full ergonomic adjustment and a range of fabrics.'},
  'lorien': {maker:'OM Seating', name:'Lórien®', kind:'Conference seating', img:img('lorien'), url:om('lorien'), cat:'catalogue/index.html#lorien/inspect', cutout:true,
    text:'A refined mesh task chair with an airy profile. Polished aluminum base option for boardroom installs.'},
  'truly': {maker:'OM Seating', name:'Truly.®', kind:'Task seating', img:img('truly'), url:om('truly'), cat:'catalogue/index.html#truly/inspect', cutout:true,
    text:'The flagship task chair: six polyback colors, four controls, three seat sizes.'},
  'om5-active': {maker:'OM Seating', name:'OM5 Active®', kind:'Active-learning seating', img:img('om5-active'), url:om('om5-active'), cat:'catalogue/index.html#om5active/inspect', cutout:true,
    text:'Active-learning seating that nests, stacks and repositions for rooms that change layout daily.'},
  'affirm': {maker:'OM Seating', name:'Affirm', kind:'Task seating', img:img('affirm'), url:om('affirm'), cutout:true,
    text:'A streamlined ergonomic task chair with proven support and exceptional value.'},
  'pt-paramount': {maker:'OM Seating', name:'PT Paramount', kind:'Executive seating', img:img('pt-paramount'), url:om('pt-paramount'), cutout:true,
    text:'Full ergonomic adjustment in a high-back executive profile for C-suite and boardroom installs.'},
  'pt-247': {maker:'OM Seating', name:'PT 24/7', kind:'24/7 intensive-use seating', img:img('pt-247'), url:om('pt-intensive-use-24-7'), cutout:true,
    text:'Rated for continuous multi-shift use: dispatch, security and hospital nursing stations. Antimicrobial upholstery.'},
  'pt-heavy-duty': {maker:'OM Seating', name:'PT Heavy Duty', kind:'Heavy-duty seating', img:img('pt-heavy-duty'), url:om('pt-intensive-use-heavy-duty'), cutout:true,
    text:'Extended weight capacity and reinforced construction for when the standard spec won’t hold.'},
  'pac-lab-stools': {maker:'OM Seating', name:'PAC® Lab Stools', kind:'Lab & cleanroom stools', img:img('pac-lab-stools'), url:om('pac-lab-stools'), cutout:true,
    text:'Height-adjustable, easy-to-sanitize polyurethane seating for wet labs, R&D benches and cleanrooms.'},
  'ce2': {maker:'OM Seating', name:'CE2', kind:'Exam stools', img:img('ce2'), url:om('ce2'), cutout:true,
    text:'Pneumatic exam stool with easy-clean upholstery and a stable five-star base. Built for the clinic floor.'},
  'werksy': {maker:'OM Seating', name:'Werksy®', kind:'Task stools', img:img('werksy'), url:om('werksy'), cat:'catalogue/index.html#werksy/inspect', cutout:true,
    text:'A configurable task stool line: specify base, seat, back, height and material in OM’s Figure Tool.'},
  'plot-twist': {maker:'OM Seating', name:'Plot Twist®', kind:'Training seating', img:img('plot-twist'), url:om('plot-twist'), cutout:true,
    text:'A swivel-back chair that lets the user face any direction without moving the chair.'},
  'tibidi': {maker:'OM Seating', name:'Tibidi®', kind:'Stacking side chair', img:img('tibidi'), url:om('tibidi'), cutout:true,
    text:'A lightweight stackable side chair for multipurpose rooms, training rooms and classrooms.'},
  'ginny': {maker:'OM Seating', name:'Ginny', kind:'Guest & collaborative seating', img:img('ginny'), url:om('ginny'), cutout:true,
    text:'A versatile seating collection pairing inviting design with ergonomic support.'},
  // Flexxform
  'ff-lounge': {maker:'Flexxform', name:'Lounge seating', kind:'Lounge & guest', img:img('ff-lounge'), url:maker('flexxform'),
    text:'Armchairs, love seats and sofas with cleanable tight seams, tablet arms and moisture barriers.'},
  'ff-modular': {maker:'Flexxform', name:'Modular seating', kind:'Modular lounge', img:img('ff-modular'), url:maker('flexxform'),
    text:'Lounge systems that link, shift and reconfigure, with ganging brackets and power integration.'},
  'ff-benches': {maker:'Flexxform', name:'Bench seating', kind:'Benches', img:img('ff-benches'), url:maker('flexxform'),
    text:'Linear and curved benches for corridors and waiting areas, with optional integrated power.'},
  'ff-ottomans': {maker:'Flexxform', name:'Ottomans & poufs', kind:'Perch seating', img:img('ff-ottomans'), url:maker('flexxform'),
    text:'Casual perch seating and geometric ottomans, light enough to move around the room.'},
  'ff-tables': {maker:'Flexxform', name:'Occasional tables', kind:'Tables & accents', img:img('ff-tables'), url:maker('flexxform'),
    text:'Laptop, drum and accent tables with laminate or Corian tops and integrated charging.'},
  // Erfi
  'erfi-connect': {maker:'Erfi', name:'elneos connect', kind:'Technical workstations', img:img('erfi-connect'), url:maker('erfi'),
    text:'Height-adjustable, ESD-capable, IoT-ready workstation with 19 worktop variants.'},
  'erfi-six': {maker:'Erfi', name:'elneos six', kind:'Lab devices', img:img('erfi-six'), url:maker('erfi'),
    text:'19″ lab devices that mount into the elneos cockpit, with voice and 3D gesture control.'},
  'erfi-test': {maker:'Erfi', name:'Test & analysis systems', kind:'Quality control', img:img('erfi-test'), url:maker('erfi'),
    text:'Automated safety and functional testing for quality assurance and production testing.'},
  'erfi-abz': {maker:'Erfi', name:'ABZ system', kind:'Assembly workstations', img:img('erfi-abz'), url:maker('erfi'),
    text:'Aluminum rear-frame workstation with stepless height adjustment and a 19″ device cockpit.'},
  'erfi-didactic': {maker:'Erfi', name:'Didactic systems', kind:'Training labs', img:img('erfi-didactic'), url:maker('erfi'),
    text:'Training workstations for schools, universities and corporate technical training.'},
  'erfi-lab': {maker:'Erfi', name:'highline lab benches', kind:'Lab benches', img:img('erfi-lab'), url:maker('erfi'),
    text:'Modular aluminum benching with integrated power, lighting and instrumentation.'},
  // LightCorp
  'lc-lighting': {maker:'LightCorp', name:'Task & linear lighting', kind:'Lighting', img:img('lc-lighting'), url:maker('lightcorp'),
    text:'Human-centric LED task lights and under-shelf linear fixtures with occupancy sensing.'},
  'lc-power': {maker:'LightCorp', name:'Power & connectivity', kind:'Power', img:img('lc-power'), url:maker('lightcorp'),
    text:'Surface, clamp-on and under-desk power modules with USB-C power delivery.'},
  'lc-accessories': {maker:'LightCorp', name:'Accessories', kind:'Cable management', img:img('lc-accessories'), url:maker('lightcorp'),
    text:'Under-desk cable troughs and wire-management spines.'},
  // Lone Star Ergo
  'ls-arms': {maker:'Lone Star Ergo', name:'Monitor arms', kind:'Monitor support', img:img('ls-arms'), url:maker('lone-start-ergo'),
    text:'Gas-spring monitor arms, VESA compatible, with quick-release mounts.'},
  'ls-bases': {maker:'Lone Star Ergo', name:'Height-adjustable bases', kind:'Sit-stand', img:img('ls-bases'), url:maker('lone-start-ergo'),
    text:'Sit-stand bases with memory presets, smooth motors and collision detection.'},
  'ls-cables': {maker:'Lone Star Ergo', name:'Cable management', kind:'Organization', img:img('ls-cables'), url:maker('lone-start-ergo'),
    text:'Flexible cable spines and wire troughs with tool-free entry.'},
  'ls-power': {maker:'Lone Star Ergo', name:'Desktop power', kind:'Power', img:img('ls-power'), url:maker('lone-start-ergo'),
    text:'Edge-clamp or grommet power with USB-C and spill-resistant outlets.'},
  // MergeWorks
  'mw-wall': {maker:'MergeWorks', name:'Acoustic wall panels', kind:'Acoustics', img:img('mw-wall'), url:maker('mergeworks'),
    text:'EchoDeco® and EchoLayer™ wall panels and tiles, 26 colors, NRC 0.85.'},
  'mw-baffles': {maker:'MergeWorks', name:'Ceiling baffles & clouds', kind:'Acoustics', img:img('mw-baffles'), url:maker('mergeworks'),
    text:'Baffles and clouds that hang from a standard ceiling grid, no structural work.'},
  'mw-desk': {maker:'MergeWorks', name:'Desk dividers', kind:'Privacy', img:img('mw-desk'), url:maker('mergeworks'),
    text:'Desk-mounted acoustic dividers: Enclave®, EchoWrap®, SwitchIT®, Midtown™.'},
  'mw-dividers': {maker:'MergeWorks', name:'Room dividers', kind:'Space division', img:img('mw-dividers'), url:maker('mergeworks'),
    text:'Villa Wall™, Urban Wall® and Fold-N-Roll: divide a room with no attachments.'},
  // SurfaceWorks
  'sw-newton': {maker:'SurfaceWorks', name:'Newton', kind:'Flip-top nesting tables', img:img('sw-newton'), url:maker('surfaceworks'),
    text:'Flip-top nesting table that moves rooms from lecture rows to group pods in seconds.'},
  'sw-dewey': {maker:'SurfaceWorks', name:'Dewey', kind:'Training tables', img:img('sw-dewey'), url:maker('surfaceworks'),
    text:'Training and flip-top tables with dense 4″ nesting and impact-resistant edges.'},
  'sw-freedom': {maker:'SurfaceWorks', name:'Freedom', kind:'Height-adjustable tables', img:img('sw-freedom'), url:maker('surfaceworks'),
    text:'Electric sit-to-stand tables with quiet lift and memory controllers.'},
  'sw-rapport': {maker:'SurfaceWorks', name:'Rapport', kind:'Conference & media tables', img:img('sw-rapport'), url:maker('surfaceworks'),
    text:'Boardroom and media tables with monitor mounts and concealed power.'},
  'sw-cafe': {maker:'SurfaceWorks', name:'Café tables', kind:'Café & hospitality', img:img('sw-cafe'), url:maker('surfaceworks'),
    text:'Breakroom and bar-height tables on heavy cast bases.'},
  'sw-storage': {maker:'SurfaceWorks', name:'Storage, carts & lecterns', kind:'Room accessories', img:img('sw-storage'), url:maker('surfaceworks'),
    text:'Storage, carts and lecterns that finish a training room.'},
  // Simii
  'si-training': {maker:'Simii', name:'Training & nesting tables', kind:'Training tables', img:img('si-training'), url:maker('simii'),
    text:'Flip-top mobile tables with dense nesting and locking casters.'},
  'si-equals': {maker:'Simii', name:'Equals tables & workstations', kind:'Workstations', img:img('si-equals'), url:maker('simii'),
    text:'Frame-based tables assembled with a single tool, with integrated cable paths.'},
  'si-meeting': {maker:'Simii', name:'Conference & meeting', kind:'Meeting tables', img:img('si-meeting'), url:maker('simii'),
    text:'Meeting tables with concealed wire management and modular bases.'},
  'si-benching': {maker:'Simii', name:'Linear benching', kind:'Benching', img:img('si-benching'), url:maker('simii'),
    text:'Open-plan benching with integrated power channels and optional privacy screens.'},
  'si-cafe': {maker:'Simii', name:'Café & communal', kind:'Café tables', img:img('si-cafe'), url:maker('simii'),
    text:'Bar and counter-height tables for cafeterias and casual meeting spots.'},
  // StudioWise
  'stw-tables': {maker:'StudioWise', name:'Dining & team tables', kind:'Custom tables', img:img('stw-desk'), url:maker('studio-wise'),
    text:'Handcrafted wood and stone tables in any finish, shape or size the project calls for.'},
  // People Signs
  'ps-wayfinding': {maker:'People Signs', name:'Wayfinding & ADA', kind:'Signage', img:img('ps-wayfinding'), url:maker('peoplesigns'),
    text:'Tactile raised lettering, Grade II Braille and directional signs.'},
  'ps-branding': {maker:'People Signs', name:'Branding', kind:'Architectural identity', img:img('ps-branding'), url:maker('peoplesigns'),
    text:'Cut letters, backlit panels and wall wraps.'},
  'ps-recognition': {maker:'People Signs', name:'Recognition', kind:'Donor displays', img:img('ps-recognition'), url:maker('peoplesigns'),
    text:'Donor and honoree displays in wood, metal and glass.'},
  // Sunline
  'sun-signature': {maker:'Sunline', name:'Sunline Signature', kind:'Panel systems', img:img('sun-signature'), url:maker('sunline'),
    text:'Tool-free sliding panel workstations, 41″ to 82.5″, with a lifetime parts-and-labor warranty.'},
  'sun-booth': {maker:'Sunline', name:'Sunline Serenity', kind:'Privacy booths', img:img('sun-booth'), url:maker('sunline'), cat:'catalogue/index.html?category=booths',
    text:'Soundproof single and multi-person booths, including a lactation station configuration.'},
  'sun-glass': {maker:'Sunline', name:'Sunline Synergy', kind:'Glass walls', img:img('sun-glass'), url:maker('sunline'),
    text:'Glass offices installed as furniture, with no construction permits.'},
  'sun-seating': {maker:'Sunline', name:'Sunline Seating', kind:'Task & guest seating', img:img('sun-seating'), url:maker('sunline'),
    text:'Task, guest, conference, nesting and stacking chairs from one source.'}
};

const spaces = {
  healthcare: {
    name:'Healthcare', short:'healthcare clinic', source:`${SITE}/healthcare/`,
    headline:'Support the people who <em>care.</em>',
    blurb:'Cleanable, 24/7 furniture for patients, caregivers and medical staff.',
    image:'../assets/healthcare.webp', width:1920, height:1086,
    alt:'A clinic corridor with teal guest chairs by a wood reception desk, a nurse station with task chairs, and exam room doors.',
    film:{
      video:null,
      beats:[
        {cam:[0,0,1], title:'Support the people who care.', text:'A healthcare floor, furnished by Cal Ergonomics.'},
        {cam:[.48,.41,.5], title:'Patient waiting & lobbies', text:'Flexxform guest seating with bleach-cleanable upholstery.', hotspot:'guest'},
        {cam:[.5,.17,.5], title:'Reception', text:'Monitor arms, power and cable management by Lone Star Ergo.', hotspot:'reception'},
        {cam:[.205,.255,.45], title:'Nurse stations & admin', text:'OM Seating PT 24/7, rated for multi-shift use.', hotspot:'nurse'},
        {cam:[.37,.22,.4], title:'Exam rooms & clinics', text:'CE2 exam stools and wayfinding by People Signs.', hotspot:'exam'},
        {cam:[0,0,1], title:'Plan your healthcare space', text:'Tap any piece below to see the products and add them to your project board.'}
      ]
    },
    views:[
      {id:'overview', name:'Entire room'},
      {id:'waiting', name:'Waiting area', cam:[.55,.38,.45]},
      {id:'nurse', name:'Nurse station', cam:[.3,.24,.36]},
      {id:'reception', name:'Reception', cam:[.56,.2,.44]}
    ],
    hotspots:[
      {id:'wayfinding', zone:'Exam rooms & clinics', label:'Wayfinding & ADA', maker:'People Signs', polys:[[1112,232,1196,214,1196,622,1114,566]], products:['ps-wayfinding','ps-branding']},
      {id:'exam', zone:'Exam rooms & clinics', label:'Exam & guest chairs', maker:'OM Seating', polys:[[1046,432,1110,432,1112,520,1048,522]], products:['ce2','ginny','pac-lab-stools']},
      {id:'nurse', zone:'Nurse stations & admin', label:'24/7 task seating', maker:'OM Seating', polys:[[780,446,880,432,892,585,862,615,792,612,778,560]], products:['pt-247','pt-heavy-duty','affirm']},
      {id:'reception', zone:'Reception', label:'Reception workstation', maker:'Lone Star Ergo', polys:[[1232,382,1862,382,1862,505,1700,512,1600,515,1490,515,1256,520,1234,560]], products:['ls-arms','ls-power','ls-cables','ls-bases']},
      {id:'table', zone:'Patient waiting & lobbies', label:'Occasional tables', maker:'Flexxform', polys:[[1576,724,1660,702,1792,722,1790,902,1700,916,1580,900]], products:['ff-tables']},
      {id:'guest', zone:'Patient waiting & lobbies', label:'Guest & lounge seating', maker:'Flexxform', polys:[[1240,896,1255,522,1482,516,1500,612,1556,616,1582,890,1556,916,1500,782,1300,782,1272,906],[1690,520,1920,512,1920,1086,1648,1086,1660,780,1690,760]], products:['ff-lounge','ff-benches','ff-modular']}
    ]
  },
  labs: {
    name:'Laboratories & Technical / ESD', short:'lab', source:`${SITE}/labs/`,
    headline:'Engineered for precision and <em>discovery.</em>',
    blurb:'Erfi technical benching and lab seating for R&D, biotech, testing and ESD work.',
    image:'../assets/labs.webp', width:1920, height:1086,
    alt:'A lab with aluminum-frame benches, overhead shelving and lighting, a power rail, a mobile pedestal and a black lab stool.',
    film:{
      video:null,
      beats:[
        {cam:[0,0,1], title:'Engineered for precision and discovery.', text:'A technical lab, furnished by Cal Ergonomics.'},
        {cam:[.4,.42,.5], title:'Lab seating', text:'OM Seating PAC® stools: wipe-down, height-adjustable, built for long shifts.', hotspot:'stool'},
        {cam:[.5,.15,.5], title:'R&D & hardware engineering', text:'Erfi elneos connect benches with integrated power and lighting.', hotspot:'bench'},
        {cam:[.3,.2,.4], title:'Electronics & ESD', text:'ESD-rated worktops with tech-edge grounding.', hotspot:'esd'},
        {cam:[.55,.55,.45], title:'Storage & organization', text:'Mobile pedestals and shelving that scale with the protocol.', hotspot:'pedestal'},
        {cam:[0,0,1], title:'Plan your lab', text:'Tap any piece below to see the products and add them to your project board.'}
      ]
    },
    views:[
      {id:'overview', name:'Entire room'},
      {id:'bench', name:'Workbench', cam:[.54,.05,.46]},
      {id:'esd', name:'ESD benches', cam:[.38,.14,.36]}
    ],
    hotspots:[
      {id:'esd', zone:'Electronics & ESD', label:'ESD workstations', maker:'Erfi', polys:[[812,252,1110,244,1112,612,962,622,806,574]], products:['erfi-connect','erfi-abz','erfi-test']},
      {id:'shelving', zone:'R&D & hardware engineering', label:'Shelving & organization', maker:'Erfi', polys:[[1236,176,1850,14,1880,14,1880,244,1236,300]], products:['erfi-lab','erfi-abz']},
      {id:'light', zone:'R&D & hardware engineering', label:'Lighting & power', maker:'LightCorp', polys:[[1326,256,1762,250,1762,306,1326,306],[1382,386,1850,386,1850,446,1382,446]], products:['lc-lighting','lc-power','lc-accessories']},
      {id:'bench', zone:'R&D & hardware engineering', label:'Technical workstation', maker:'Erfi', polys:[[1062,490,1500,488,1874,590,1872,640,1666,650,1430,640,1225,600,1100,560]], products:['erfi-connect','erfi-lab','erfi-didactic']},
      {id:'device', zone:'Quality control & calibration', label:'Measurement devices', maker:'Erfi', polys:[[1520,446,1712,446,1712,560,1520,546]], products:['erfi-six','erfi-test']},
      {id:'pedestal', zone:'Storage & organization', label:'Mobile pedestals', maker:'Erfi', polys:[[1420,618,1610,642,1612,1060,1432,1010]], products:['erfi-lab']},
      {id:'stool', zone:'Lab seating', label:'Lab stools', maker:'OM Seating', polys:[[1106,486,1220,478,1250,630,1376,660,1396,936,1256,986,1100,936,1124,690]], products:['pac-lab-stools','werksy','ce2']}
    ]
  },
  education: {
    name:'Education', short:'classroom', source:`${SITE}/education/`,
    headline:'Inspire the spaces where minds <em>grow.</em>',
    blurb:'Mobile, nesting and stackable furniture for classrooms that change by the hour.',
    image:'../assets/education.webp', width:1920, height:1086,
    alt:'A sunlit classroom with rows of mobile tables and sage chairs, folded nesting tables, an acoustic pin wall, a bookshelf, and wood study tables by the windows.',
    film:{
      video:null,
      beats:[
        {cam:[0,0,1], title:'Inspire the spaces where minds grow.', text:'A learning space, furnished by Cal Ergonomics.'},
        {cam:[.18,.35,.5], title:'K–12 & university classrooms', text:'Mobile training tables and active seating.', hotspot:'rows'},
        {cam:[.45,.21,.4], title:'Flip-top nesting', text:'SurfaceWorks Newton folds and nests to clear the floor in seconds.', hotspot:'nesting'},
        {cam:[.345,.035,.45], title:'Acoustics', text:'MergeWorks wall panels calm a hard-surface room.', hotspot:'acoustic'},
        {cam:[.55,.375,.45], title:'Libraries & student commons', text:'Wood study tables and stackable chairs.', hotspot:'study'},
        {cam:[0,0,1], title:'Plan your learning space', text:'Tap any piece below to see the products and add them to your project board.'}
      ]
    },
    views:[
      {id:'overview', name:'Entire room'},
      {id:'classroom', name:'Classroom rows', cam:[.29,.3,.44]},
      {id:'commons', name:'Study commons', cam:[.68,.3,.32]}
    ],
    hotspots:[
      {id:'lighting', zone:'K–12 & university classrooms', label:'Linear lighting', maker:'LightCorp', polys:[[585,12,1505,12,1505,42,585,42],[585,94,1370,94,1370,116,585,116]], products:['lc-lighting','lc-power']},
      {id:'storage', zone:'K–12 & university classrooms', label:'Storage & carts', maker:'SurfaceWorks', polys:[[585,160,826,160,826,446,585,446]], products:['sw-storage']},
      {id:'acoustic', zone:'Acoustics', label:'Acoustic wall panels', maker:'MergeWorks', polys:[[832,176,1384,176,1384,352,1100,352,1100,392,832,392]], products:['mw-wall','mw-baffles','mw-dividers']},
      {id:'nesting', zone:'K–12 & university classrooms', label:'Flip-top nesting tables', maker:'SurfaceWorks', polys:[[1100,352,1396,352,1404,540,1100,522]], products:['sw-newton','sw-dewey']},
      {id:'rows', zone:'K–12 & university classrooms', label:'Training tables', maker:'Simii', polys:[[585,446,1060,452,1072,690,1000,752,940,990,880,990,900,662,585,640]], products:['si-training','si-equals']},
      {id:'study', zone:'Libraries & student commons', label:'Study & café tables', maker:'StudioWise', polys:[[1486,456,1910,466,1910,520,1640,540,1640,690,1600,690,1600,520,1486,500],[1650,662,1920,642,1920,1086,1700,1040,1690,702]], products:['stw-tables','sw-cafe','si-cafe']},
      {id:'chairs', zone:'K–12 & university classrooms', label:'Stacking & active chairs', maker:'OM Seating', polys:[[590,620,752,616,842,680,872,936,792,1010,640,916,590,862],[1442,456,1608,456,1620,680,1482,680],[1552,676,1842,700,1852,1086,1540,1086]], products:['om5-active','tibidi','plot-twist','yes']}
    ]
  },
  // Spaces below have products and copy but no scene yet. The pipeline
  // (docs/SPACE-PIPELINE.md, step 2) produces their photo, film and hotspots.
  esd: {
    name:'Electronics & ESD', short:'ESD lab', source:`${SITE}/esd/`, scene:'labs',
    headline:'Protect what you can’t <em>see.</em>',
    blurb:'Workstations and seating that control static around sensitive electronics.',
    groups:[
      {zone:'Laboratories & R&D', label:'ESD workstations', maker:'Erfi', products:['erfi-connect','erfi-six','erfi-abz']},
      {zone:'Electronics manufacturing', label:'Test & analysis', maker:'Erfi', products:['erfi-test']},
      {zone:'Technical workstations', label:'ESD seating', maker:'OM Seating', products:['pac-lab-stools','werksy']}
    ]
  },
  government: {
    name:'Government', short:'civic office', source:`${SITE}/government/`,
    headline:'Functional government <em>spaces.</em>',
    blurb:'Durable, ergonomic furniture for federal, state and municipal facilities.',
    groups:[
      {zone:'Open offices', label:'Workstations', maker:'Sunline', products:['sun-signature','sun-glass']},
      {zone:'Open offices', label:'Task seating', maker:'OM Seating', products:['truly','affirm','pt-247']},
      {zone:'Conference rooms', label:'Conference tables', maker:'SurfaceWorks', products:['sw-rapport','si-meeting']},
      {zone:'Lobbies & public counters', label:'Wayfinding & recognition', maker:'People Signs', products:['ps-wayfinding','ps-recognition','ps-branding']}
    ]
  },
  publicspaces: {
    name:'Public spaces & hospitality', short:'lobby', source:`${SITE}/publicspaces/`,
    headline:'Elevating spaces, exceptional <em>experiences.</em>',
    blurb:'Lobby, dining and meeting furniture built for high-traffic hospitality.',
    groups:[
      {zone:'Hotel lobby & lounge', label:'Lounge seating', maker:'Flexxform', products:['ff-lounge','ff-modular','ff-ottomans','ff-benches']},
      {zone:'Restaurant & dining', label:'Dining tables', maker:'StudioWise', products:['stw-tables','sw-cafe','si-cafe']},
      {zone:'Conference & meeting rooms', label:'Meeting seating', maker:'OM Seating', products:['lorien','ginny','tibidi']},
      {zone:'Acoustics', label:'Acoustic panels', maker:'MergeWorks', products:['mw-wall','mw-baffles']}
    ]
  }
};

// Spaces with a scene expose their hotspots as groups too, so every tool can
// use one list.
for (const space of Object.values(spaces)) {
  if (space.hotspots && !space.groups) space.groups = space.hotspots;
}
window.calProducts = products;
window.calSpaces = spaces;
})();
