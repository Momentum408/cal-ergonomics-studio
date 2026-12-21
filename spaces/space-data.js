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
    text:'OM’s value-tier contract chair without the value-tier feel. Full ergonomic adjustment and a range of fabrics.', use:'Task and guest seating', when:'A full-adjustment chair at a value price point'},
  'lorien': {maker:'OM Seating', name:'Lórien®', kind:'Conference seating', img:img('lorien'), url:om('lorien'), cat:'catalogue/index.html#lorien/inspect', cutout:true,
    text:'A refined mesh task chair with an airy profile. Polished aluminum base option for boardroom installs.'},
  'truly': {maker:'OM Seating', name:'Truly.®', kind:'Task seating', img:img('truly'), url:om('truly'), cat:'catalogue/index.html#truly/inspect', cutout:true,
    text:'The flagship task chair: six polyback colors, four controls, three seat sizes.', use:'Open-plan and private-office workstations', when:'People sit for long stretches and need full adjustment'},
  'om5-active': {maker:'OM Seating', name:'OM5 Active®', kind:'Active-learning seating', img:img('om5-active'), url:om('om5-active'), cat:'catalogue/index.html#om5active/inspect', cutout:true,
    text:'Active-learning seating for rooms that change layout often. Confirm nesting and stacking options for your configuration with your rep.', use:'Active-learning classrooms', when:'Rooms change between lecture and group work'},
  'affirm': {maker:'OM Seating', name:'Affirm', kind:'General task seating', img:img('affirm'), url:om('affirm'), cutout:true,
    text:'General-purpose ergonomic task seating for administrative workstations and reception desks.', use:'Administration and reception desks', when:'Selecting general-purpose task seating'},
  'pt-paramount': {maker:'OM Seating', name:'PT Paramount', kind:'Executive seating', img:img('pt-paramount'), url:om('pt-paramount'), cutout:true,
    text:'Full ergonomic adjustment in a high-back executive profile for C-suite and boardroom installs.'},
  'pt-247': {maker:'OM Seating', name:'PT 24/7', kind:'24/7 intensive-use seating', img:img('pt-247'), url:om('pt-intensive-use-24-7'), cutout:true,
    text:'Intensive-use seating built for multi-shift work such as dispatch, security and nursing stations.', use:'Shared, multi-shift workstations: nurse stations, dispatch, security', when:'Seats are used around the clock by several people'},
  'pt-heavy-duty': {maker:'OM Seating', name:'PT Heavy Duty', kind:'Higher-capacity seating', img:img('pt-heavy-duty'), url:om('pt-intensive-use-heavy-duty'), cutout:true,
    text:'Reinforced task seating for applications that need a higher user-weight rating.', use:'Higher-capacity task seating', when:'The project needs additional user-weight capacity'},
  'pac-lab-stools': {maker:'OM Seating', name:'PAC® Lab Stools', kind:'Lab & cleanroom stools', img:img('pac-lab-stools'), url:om('pac-lab-stools'), cutout:true,
    text:'Height-adjustable, easy-to-sanitize polyurethane seating for wet labs, R&D benches and cleanrooms.', use:'Labs, procedure areas and cleanrooms', when:'Surfaces must be sanitized often'},
  'ce2': {maker:'OM Seating', name:'CE2', kind:'Exam stools', img:img('ce2'), url:om('ce2'), cutout:true,
    text:'Pneumatic exam stool with easy-clean upholstery and a stable five-star base. Built for the clinic floor.', use:'Exam and treatment rooms', when:'Clinicians need a mobile, easy-clean stool'},
  'werksy': {maker:'OM Seating', name:'Werksy®', kind:'Task stools', img:img('werksy'), url:om('werksy'), cat:'catalogue/index.html#werksy/inspect', cutout:true,
    text:'A configurable task stool line: specify base, seat, back, height and material in OM’s Figure Tool.', use:'Task stools at bench and counter height', when:'You want to configure base, seat, back and height'},
  'plot-twist': {maker:'OM Seating', name:'Plot Twist®', kind:'Training seating', img:img('plot-twist'), url:om('plot-twist'), cutout:true,
    text:'A swivel-back chair that lets the user face any direction without moving the chair.', use:'Training rooms and collaborative areas', when:'Users turn between the front of the room and their group'},
  'tibidi': {maker:'OM Seating', name:'Tibidi®', kind:'Stacking side chair', img:img('tibidi'), url:om('tibidi'), cutout:true,
    text:'A lightweight stackable side chair for multipurpose rooms, training rooms and classrooms.', use:'Multipurpose and training rooms', when:'Chairs must stack away quickly'},
  'ginny': {maker:'OM Seating', name:'Ginny', kind:'Guest & collaborative seating', img:img('ginny'), url:om('ginny'), cutout:true,
    text:'A versatile seating collection pairing inviting design with ergonomic support.', use:'Guest seating in offices and consult rooms', when:'You want one family for guest and collaborative seating'},
  // Flexxform
  'ff-sol': {maker:'Flexxform', name:'Sol (SOL248)', kind:'Modular lounge', img:img('ff-sol'), url:'https://www.flexxform.co/products/sol',
    text:'Armless two-seat lounge module that combines with corner and ottoman modules from the Sol family.', use:'Reception and breakout lounges', when:'A lounge needs to reconfigure as modules rather than fixed sofas'},
  'ff-lounge': {maker:'Flexxform', name:'Lounge seating', kind:'Lounge & guest', img:img('ff-lounge'), url:maker('flexxform'),
    text:'Armchairs, love seats and sofas with cleanable tight seams, tablet arms and moisture barriers.', use:'Waiting rooms and lobbies: armchairs, love seats, sofas', when:'Seats need cleanable seams, moisture barriers or tablet arms'},
  'ff-modular': {maker:'Flexxform', name:'Modular seating', kind:'Modular lounge', img:img('ff-modular'), url:maker('flexxform'),
    text:'Lounge systems that link, shift and reconfigure, with ganging brackets and power integration.', use:'Linked lounge runs', when:'The layout needs to reconfigure or include power'},
  'ff-benches': {maker:'Flexxform', name:'Bench seating', kind:'Benches', img:img('ff-benches'), url:maker('flexxform'),
    text:'Linear and curved benches for corridors and waiting areas, with optional integrated power.', use:'Corridors and waiting areas', when:'Seating many people along a wall, with optional power'},
  'ff-ottomans': {maker:'Flexxform', name:'Ottomans & poufs', kind:'Perch seating', img:img('ff-ottomans'), url:maker('flexxform'),
    text:'Casual perch seating and geometric ottomans, light enough to move around the room.', use:'Casual perch seating alongside waiting chairs', when:'Adding light, movable seats around the main seating'},
  'ff-tables': {maker:'Flexxform', name:'Occasional tables', kind:'Tables & accents', img:img('ff-tables'), url:maker('flexxform'),
    text:'Laptop, drum and accent tables with laminate or Corian tops and integrated charging.', use:'Beside waiting seating', when:'Guests need a surface or a charging point'},
  // Erfi
  'erfi-connect': {maker:'Erfi', name:'elneos connect', kind:'Technical workstations', img:img('erfi-connect'), url:maker('erfi'),
    text:'Height-adjustable, ESD-capable, IoT-ready workstation with 19 worktop variants.', use:'Electronics R&D, assembly and testing', when:'Benches need height adjustment, ESD options and integrated instruments'},
  'erfi-six': {maker:'Erfi', name:'elneos six', kind:'Lab devices', img:img('erfi-six'), url:maker('erfi'),
    text:'19″ lab devices that mount into the elneos cockpit, with voice and 3D gesture control.', use:'Instrument modules mounted in the bench cockpit', when:'Test equipment should sit within reach, off the worktop'},
  'erfi-test': {maker:'Erfi', name:'Test & analysis systems', kind:'Quality control', img:img('erfi-test'), url:maker('erfi'),
    text:'Automated safety and functional testing for quality assurance and production testing.', use:'Quality assurance and production testing', when:'You need a complete safety or functional test system'},
  'erfi-abz': {maker:'Erfi', name:'ABZ system', kind:'Assembly workstations', img:img('erfi-abz'), url:maker('erfi'),
    text:'Aluminum rear-frame workstation with stepless height adjustment and a 19″ device cockpit.', use:'Assembly and R&D workstations', when:'Users need stepless height adjustment and a device cockpit'},
  'erfi-didactic': {maker:'Erfi', name:'Didactic systems', kind:'Training labs', img:img('erfi-didactic'), url:maker('erfi'),
    text:'Training workstations for schools, universities and corporate technical training.', use:'Schools, universities and technical training', when:'Equipping a teaching or training lab'},
  'erfi-lab': {maker:'Erfi', name:'highline lab benches', kind:'Lab benches', img:img('erfi-lab'), url:maker('erfi'),
    text:'Modular aluminum benching with integrated power, lighting and instrumentation.', use:'Modular lab benching runs', when:'Benches need integrated power, lighting and instrumentation'},
  // LightCorp
  'lc-lighting': {maker:'LightCorp', name:'Task & linear lighting', kind:'Lighting', img:img('lc-lighting'), url:maker('lightcorp'),
    text:'Human-centric LED task lights and under-shelf linear fixtures with occupancy sensing.', use:'Task and under-shelf lighting', when:'Bench work needs even, glare-controlled light'},
  'lc-power': {maker:'LightCorp', name:'Power & connectivity', kind:'Power', img:img('lc-power'), url:maker('lightcorp'),
    text:'Surface, clamp-on and under-desk power modules with USB-C power delivery.', use:'Power at the bench or desk', when:'Users need outlets and USB-C within reach'},
  'lc-accessories': {maker:'LightCorp', name:'Accessories', kind:'Cable management', img:img('lc-accessories'), url:maker('lightcorp'),
    text:'Under-desk cable troughs and wire-management spines.', use:'Cable troughs and spines', when:'Keeping cords off the floor and worktop'},
  // Lone Star Ergo
  'ls-arms': {maker:'Lone Star Ergo', name:'Monitor arms', kind:'Monitor support', img:img('ls-arms'), url:maker('lone-start-ergo'),
    text:'Gas-spring monitor arms, VESA compatible, with quick-release mounts.', use:'Reception and clinical workstations', when:'Screens must adjust between users and shifts'},
  'ls-bases': {maker:'Lone Star Ergo', name:'Height-adjustable bases', kind:'Sit-stand', img:img('ls-bases'), url:maker('lone-start-ergo'),
    text:'Sit-stand bases with memory presets, smooth motors and collision detection.', use:'Sit-stand workstations', when:'Staff alternate between sitting and standing'},
  'ls-cables': {maker:'Lone Star Ergo', name:'Cable management', kind:'Organization', img:img('ls-cables'), url:maker('lone-start-ergo'),
    text:'Flexible cable spines and wire troughs with tool-free entry.', use:'Cable routing under and along the desk', when:'Keeping cords off the floor and work surface'},
  'ls-power': {maker:'Lone Star Ergo', name:'Desktop power', kind:'Power', img:img('ls-power'), url:maker('lone-start-ergo'),
    text:'Edge-clamp or grommet power with USB-C and spill-resistant outlets.', use:'Desktop power at the work surface', when:'Staff need power and USB-C at the desk'},
  // MergeWorks
  'mw-wall': {maker:'MergeWorks', name:'Acoustic wall panels', kind:'Acoustics', img:img('mw-wall'), url:maker('mergeworks'),
    text:'EchoDeco® and EchoLayer™ wall panels and tiles, 26 colors, NRC 0.85.', use:'Acoustic wall panels and tiles', when:'Reducing echo in classrooms and commons'},
  'mw-baffles': {maker:'MergeWorks', name:'Ceiling baffles & clouds', kind:'Acoustics', img:img('mw-baffles'), url:maker('mergeworks'),
    text:'Baffles and clouds that hang from a standard ceiling grid, no structural work.', use:'Ceiling baffles and clouds', when:'Treating sound overhead without structural work'},
  'mw-desk': {maker:'MergeWorks', name:'Desk dividers', kind:'Privacy', img:img('mw-desk'), url:maker('mergeworks'),
    text:'Desk-mounted acoustic dividers: Enclave®, EchoWrap®, SwitchIT®, Midtown™.', use:'Desk-mounted screens', when:'Adding privacy and sound control between neighbours'},
  'mw-dividers': {maker:'MergeWorks', name:'Room dividers', kind:'Space division', img:img('mw-dividers'), url:maker('mergeworks'),
    text:'Villa Wall™, Urban Wall® and Fold-N-Roll: divide a room with no attachments.', use:'Freestanding room division', when:'Dividing a room with no attachments'},
  // SurfaceWorks
  'sw-newton': {maker:'SurfaceWorks', name:'Newton', kind:'Flip-top nesting tables', img:img('sw-newton'), url:maker('surfaceworks'),
    text:'Flip-top nesting table that moves rooms from lecture rows to group pods in seconds.', use:'Flip-top nesting tables', when:'Rooms switch between rows and group pods'},
  'sw-dewey': {maker:'SurfaceWorks', name:'Dewey', kind:'Training tables', img:img('sw-dewey'), url:maker('surfaceworks'),
    text:'Training and flip-top tables with dense 4″ nesting and impact-resistant edges.', use:'Training and flip-top tables', when:'You need dense nesting and durable edges'},
  'sw-freedom': {maker:'SurfaceWorks', name:'Freedom', kind:'Height-adjustable tables', img:img('sw-freedom'), url:maker('surfaceworks'),
    text:'Electric sit-to-stand tables with quiet lift and memory controllers.'},
  'sw-rapport': {maker:'SurfaceWorks', name:'Rapport', kind:'Conference & media tables', img:img('sw-rapport'), url:maker('surfaceworks'),
    text:'Boardroom and media tables with monitor mounts and concealed power.'},
  'sw-cafe': {maker:'SurfaceWorks', name:'Café tables', kind:'Café & hospitality', img:img('sw-cafe'), url:maker('surfaceworks'),
    text:'Breakroom and bar-height tables on heavy cast bases.', use:'Café and bar-height tables', when:'Adding casual perch seating spots'},
  'sw-storage': {maker:'SurfaceWorks', name:'Storage, carts & lecterns', kind:'Room accessories', img:img('sw-storage'), url:maker('surfaceworks'),
    text:'Storage, carts and lecterns that finish a training room.', use:'Storage, carts and lecterns', when:'Finishing a training room or classroom'},
  // Simii
  'si-training': {maker:'Simii', name:'Training & nesting tables', kind:'Training tables', img:img('si-training'), url:maker('simii'),
    text:'Flip-top mobile tables with dense nesting and locking casters.', use:'Mobile training tables', when:'Tables must fold, nest and roll away'},
  'si-equals': {maker:'Simii', name:'Equals tables & workstations', kind:'Workstations', img:img('si-equals'), url:maker('simii'),
    text:'Frame-based tables assembled with a single tool, with integrated cable paths.', use:'Frame-based tables and workstations', when:'Permanent tables with cable paths'},
  'si-meeting': {maker:'Simii', name:'Conference & meeting', kind:'Meeting tables', img:img('si-meeting'), url:maker('simii'),
    text:'Meeting tables with concealed wire management and modular bases.'},
  'si-benching': {maker:'Simii', name:'Linear benching', kind:'Benching', img:img('si-benching'), url:maker('simii'),
    text:'Open-plan benching with integrated power channels and optional privacy screens.'},
  'si-cafe': {maker:'Simii', name:'Café & communal', kind:'Café tables', img:img('si-cafe'), url:maker('simii'),
    text:'Bar and counter-height tables for cafeterias and casual meeting spots.', use:'Café and counter-height tables', when:'Furnishing cafeterias and casual study'},
  // StudioWise
  'stw-tables': {maker:'StudioWise', name:'Dining & team tables', kind:'Custom tables', img:img('stw-desk'), url:maker('studio-wise'),
    text:'Handcrafted wood and stone tables in any finish, shape or size the project calls for.', use:'Study and team tables', when:'A custom size, shape or finish is needed'},
  // People Signs
  'ps-wayfinding': {maker:'People Signs', name:'Wayfinding & ADA', kind:'Signage', img:img('ps-wayfinding'), url:maker('peoplesigns'),
    text:'Tactile raised lettering, Grade II Braille and directional signs.', use:'Room IDs, directional and ADA signage', when:'Patients need to find their way on their own'},
  'ps-branding': {maker:'People Signs', name:'Branding', kind:'Architectural identity', img:img('ps-branding'), url:maker('peoplesigns'),
    text:'Cut letters, backlit panels and wall wraps.', use:'Lobby identity and feature walls', when:'Bringing the practice’s brand into the space'},
  'ps-recognition': {maker:'People Signs', name:'Recognition', kind:'Donor displays', img:img('ps-recognition'), url:maker('peoplesigns'),
    text:'Donor and honoree displays in wood, metal and glass.'},
  // Sunline
  'sun-signature': {maker:'Sunline', name:'Sunline Signature', kind:'Panel systems', img:img('sun-signature'), url:maker('sunline'),
    text:'Tool-free sliding panel workstations, 41″ to 82.5″, with a lifetime parts-and-labor warranty.', use:'Open-plan workstations and cubicles', when:'Teams need panel privacy that can be reconfigured'},
  'sun-booth': {maker:'Sunline', name:'Sunline Serenity', kind:'Privacy booths', img:img('sun-booth'), url:maker('sunline'), cat:'catalogue/index.html?category=booths',
    text:'Soundproof single and multi-person booths, including a lactation station configuration.', use:'Private calls, consults and lactation rooms', when:'A quiet room without construction'},
  'sun-glass': {maker:'Sunline', name:'Sunline Synergy', kind:'Glass walls', img:img('sun-glass'), url:maker('sunline'),
    text:'Glass offices installed as furniture, with no construction permits.'},
  'sun-seating': {maker:'Sunline', name:'Sunline Seating', kind:'Task & guest seating', img:img('sun-seating'), url:maker('sunline'),
    text:'Task, guest, conference, nesting and stacking chairs from one source.'}
};

const spaces = {
  healthcare: {
    name:'Healthcare', short:'clinic', source:`${SITE}/healthcare/`, revised:'2026-12-21', code:'HC',
    guide:'Planning considerations for patient seating, clinical workstations, upholstery and privacy.',
    drawerNote:'Confirm duty rating, weight capacity, upholstery compatibility, warranty and lead time for the selected configuration with your Cal Ergonomics rep.',
    headline:'Support the people who <em>care.</em>',
    blurb:'Furniture for patient comfort, clinical work and around-the-clock care.',
    image:'../assets/healthcare-room.webp?v=3', occupied:'../assets/healthcare-room-people.webp?v=3', width:1920, height:1072,
    alt:'A sunlit clinic lobby with sage-green guest chairs, grey upholstered benches and oak drum tables, a freestanding glass-door privacy booth, a corridor with a nurse station, task chairs and an exam stool, and a white reception desk with monitors on arms in front of an oak slat wall.',
    film:{
      // One continuous Kling 4.0 take (lobby → reception → corridor → nurse
      // station, 30 s) plus a Kling 4.5 return to the lobby (15 s).
      video:'../assets/healthcare-film.mp4?v=2',
      // Phone portrait: its own 9:16 Kling fly-through (15 s take + 13 s continuation).
      phoneVideo:'../assets/healthcare-film-phone.mp4?v=p1', phonePoster:'../assets/healthcare-film-phone.webp?v=p1', poster:'../assets/healthcare-room.webp?v=3', focusX:.6,
      // Phone framing follows the furniture: [film progress, focus x].
      focus:[[0,.72],[.18,.72],[.3,.5],[.42,.38],[.55,.36],[.72,.33],[.82,.4],[1,.5]],
      scroll:1000,
      beats:[
        {at:0, title:'Support the people who care.', text:'A healthcare floor, furnished by Cal Ergonomics.'},
        {at:.08, title:'Patient waiting & reception', text:'Flexxform waiting chairs, benches and occasional tables, with upholstery chosen to suit your cleaning protocol.', cta:'See the waiting-area seating', spot:'lounge'},
        {at:.42, title:'Nurse stations & exam rooms', text:'OM Seating intensive-use task chairs for nurse stations, with mobile exam stools for treatment rooms.', cta:'See the clinical seating', spot:'nurse'},
        {at:.78, title:'Plan your healthcare space', text:'Select a piece to compare products, review details and build your project board.', cta:'Compare products'}
      ]
    },
    hotspots:[
      {id:'lounge', zone:'Patient waiting & reception', label:'Waiting-room chairs', maker:'Flexxform', polys:[[48,495,180,488,215,500,225,590,240,600,245,815,228,815,215,720,180,720,170,780,160,780,165,720,70,720],[205,485,305,478,330,545,435,550,448,600,440,705,425,710,420,660,372,665,372,750,355,750,350,690,300,690,290,740,278,740,282,665,240,660,222,560],[1261,515,1238,858,1253,853,1260,743,1291,762,1298,918,1312,916,1312,771,1556,767,1561,910,1578,912,1571,636,1495,603,1481,515],[1698,509,1689,522,1694,616,1706,611,1781,635,1793,789,1805,789,1800,653,1860,649,1881,634,1919,629,1919,551,1899,510,1857,504],[1673,771,1649,1071,1680,1071,1685,975,1785,1071,1843,1071,1825,840,1797,814,1715,773]], products:['ff-lounge'], related:{title:'Related perch seating', products:['ff-ottomans']}},
      {id:'bench', zone:'Patient waiting & reception', label:'Bench seating', maker:'Flexxform', polys:[[697,693,510,684,246,818,238,945,255,1030,274,1025,282,975,496,978,503,1031,520,1033,538,963,596,901,605,920,627,910,633,863,671,821,688,838],[1106,555,1104,611,1116,666,1122,667,1131,706,1243,707,1254,590,1210,554]], products:['ff-benches','ff-modular']},
      {id:'table', zone:'Patient waiting & reception', label:'Occasional tables', maker:'Flexxform', polys:[[1576,712,1640,700,1700,698,1760,702,1792,716,1790,890,1740,908,1660,910,1600,900,1576,888],[440,604,480,600,506,610,506,712,480,724,445,728,440,690],[137,731,46,722,45,729,20,727,0,734,0,965,91,946,125,931,144,911,144,737]], products:['ff-tables']},
      {id:'reception', zone:'Patient waiting & reception', label:'Monitor arms', maker:'Lone Star Ergo', polys:[[1414,409,1452,397,1450,386,1477,385,1479,401,1473,416,1458,410,1418,420],[1738,388,1762,385,1770,398,1790,400,1790,414,1770,416,1745,414,1738,405]], products:['ls-arms'], related:{title:'Related at the reception desk', products:['ls-power','ls-cables','ls-bases']}},
      {id:'nurse', zone:'Nurse stations & exam rooms', label:'Clinical task seating', maker:'OM Seating', lx:-70, polys:[[838,432,872,428,878,470,900,462,902,515,880,528,870,548,893,568,895,582,870,575,850,560,852,590,868,604,840,606,825,595,800,605,798,590,830,575,840,548,815,535,800,505,830,495],[783,470,825,470,830,540,800,565,782,560]], products:['pt-247','pt-heavy-duty'], related:{title:'Also for administration & reception', products:['affirm']}},
      {id:'stool', zone:'Nurse stations & exam rooms', label:'Exam stools', maker:'OM Seating', leader:true, polys:[[642,586,662,579,720,579,741,588,740,606,700,612,700,690,732,692,770,700,778,712,740,716,738,730,724,730,700,712,672,712,640,708,646,698,686,690,686,612,644,606]], products:['ce2'], related:{title:'Other clinical seating', products:['pac-lab-stools']}},
      {id:'guest', zone:'Nurse stations & exam rooms', label:'Clinic guest chairs', maker:'OM Seating', lx:90, polys:[[940,432,978,430,985,455,990,512,940,515],[1050,448,1100,445,1108,470,1106,515,1048,515]], products:['ginny','yes']},
      {id:'booth', zone:'Privacy & quiet rooms', label:'Privacy booth', maker:'Sunline', polys:[[432,202,470,192,612,190,640,196,690,214,704,248,702,652,690,668,640,684,610,676,436,668]], products:['sun-booth']}
    ],
    // On the spec sheet and board but not pictured in the room.
    extraGroups:[
      {id:'wayfinding', zone:'Wayfinding & signage (not pictured)', label:'Wayfinding & ADA signage', maker:'People Signs', products:['ps-wayfinding','ps-branding']}
    ]
  },
  labs: {
    name:'Laboratories & Technical / ESD', short:'lab', source:`${SITE}/labs/`,
    guide:'Planning considerations for ESD benches, lab seating, task lighting and power at the bench.',
    revised:'2026-12-21', code:'LA',
    drawerNote:'Confirm worktop size and material, equipment loads, electrical requirements and ESD provisions (worksurface, grounding, seating) for the selected configuration with your Cal Ergonomics rep.',
    headline:'Engineered for precision and <em>discovery.</em>',
    blurb:'Erfi technical workbenches and coordinated lab seating for electronics, R&D and ESD-controlled environments.',
    image:'../assets/labs-room.webp?v=3', occupied:'../assets/labs-room-people.webp?v=4', width:1920, height:1072,
    alt:'A full-width electronics lab: two rows of grey height-adjustable benches with shelves, test devices and power rails, black and orange lab stools, and blue-pedestal workstations by the windows. An orange lab stool at a grey height-adjustable bench with a monitor arm, overhead shelf with lab devices and LED light, and a row of workstations with blue drawer pedestals by the windows.',
    film:{
      video:'../assets/labs-film.mp4?v=2',
      // Phone portrait: its own 9:16 Kling fly-through (15 s take + 13 s continuation).
      phoneVideo:'../assets/labs-film-phone.mp4?v=p1', phonePoster:'../assets/labs-film-phone.webp?v=p1', poster:'../assets/labs-room.webp?v=3', focusX:.6,
      focus:[[0,.66],[.1,.74],[.18,.8],[.28,.72],[.36,.64],[.45,.72],[.55,.78],[.62,.64],[.72,.64],[.85,.58],[1,.6]],
      scroll:860,
      beats:[
        {at:0, title:'Engineered for precision and discovery.', text:'A technical lab, furnished by Cal Ergonomics.'},
        {at:.1, title:'The electronics workbench', text:'Pair Erfi elneos connect benches with elneos six instruments, task lighting and power for electronics testing.', cta:'Explore technical benches', spot:'bench'},
        {at:.34, title:'R&D & assembly', text:'Combine Erfi ABZ workstations with mobile storage, adjustable stools and dividers for individual or shared work.', cta:'Explore R&D workstations', spot:'abz'},
        {at:.74, title:'Plan your lab', text:'Compare bench configurations, seating and accessories. Save your selections for a specification review with our team.', cta:'Explore the products'}
      ]
    },
    hotspots:[
      {id:'abz', zone:'R&D & hardware engineering', label:'ABZ workstations', pm:[980,500], maker:'Erfi', polys:[[880,418,1255,418,1255,620,1115,622,965,626,910,600,885,575]], products:['erfi-abz'], related:{title:'Related lab benching', products:['erfi-lab']}},
      {id:'dividers', zone:'R&D & hardware engineering', label:'Desk dividers', pm:[640,380], maker:'MergeWorks', polys:[[875,345,995,345,995,425,875,425],[1020,345,1145,345,1145,420,1020,420],[565,345,685,345,685,430,565,430]], products:['mw-desk'], related:{title:'Freestanding alternative', products:['mw-dividers']}},
      {id:'werksy', zone:'R&D & hardware engineering', label:'Task stools', smooth:true, maker:'OM Seating', pm:[440,790], at:[230,770], polys:[[815,405,845,405,850,455,885,470,885,520,860,530,885,565,810,565,830,530,820,460],[585,420,612,420,610,480,640,505,625,560,620,600,628,640,540,640,560,600,548,520,580,500]], products:['werksy'], related:{title:'For wet labs and cleanrooms', products:['pac-lab-stools']}},
      {id:'light', zone:'Lighting & power', label:'Task lighting', maker:'LightCorp', pm:[1720,300], at:[1790,185], polys:[[1320,240,1850,222,1850,262,1320,300],[150,280,460,320,460,335,150,300]], products:['lc-lighting'], related:{title:'Coordinate with', products:['lc-accessories']}},
      {id:'power', zone:'Lighting & power', label:'Power modules', maker:'LightCorp', pm:[1840,560], at:[1800,520], polys:[[1720,395,1845,395,1845,462,1720,462],[1340,385,1385,385,1385,425,1340,425],[85,405,130,405,130,462,85,462]], products:['lc-power'], related:{title:'Desktop power alternative', products:['ls-power']}},
      {id:'devices', zone:'Electronics & testing', label:'elneos six devices', pm:[1450,160], maker:'Erfi', at:[1480,80], polys:[[1395,120,1615,120,1615,258,1395,258],[200,195,330,195,330,300,200,300]], products:['erfi-six'], related:{title:'Complete test systems', products:['erfi-test']}},
      {id:'arm', zone:'Electronics & testing', label:'Monitor arms', maker:'Lone Star Ergo', pm:[1570,545], at:[1690,330], polys:[[1633,357,1610,348,1560,366,1555,309,1427,316,1419,445,1554,458,1578,429,1556,439,1557,399,1616,378,1615,413,1574,457,1633,405]], products:['ls-arms'], related:{title:'Coordinate with', products:['ls-cables']}},
      {id:'bench', zone:'Electronics & testing', label:'elneos connect bench', maker:'Erfi', pm:[1720,800], at:[1530,720], polys:[[1080,482,1870,560,1870,615,1520,625,1340,600,1225,560,1078,506],[80,470,560,440,560,520,330,560,80,560]], products:['erfi-connect'], related:{title:'Other applications: teaching and training labs', products:['erfi-didactic']}},
      {id:'stool', zone:'Lab seating', label:'Lab stools', smooth:true, maker:'OM Seating', pm:[1260,700], at:[940,880], polys:[[1109,473,1127,682,1238,703,1233,799,1147,820,1154,872,1108,889,1099,929,1119,932,1128,900,1229,886,1232,966,1255,973,1257,905,1279,887,1368,907,1369,936,1389,942,1389,898,1339,876,1353,826,1263,801,1257,762,1263,700,1306,739,1275,695,1376,664,1282,625,1212,626,1222,579,1194,497],[499,583,396,577,335,606,335,623,425,634,430,684,420,721,354,721,343,746,356,762,352,789,311,808,315,844,335,838,333,814,411,791,436,807,447,857,469,846,453,787,544,791,551,815,570,810,559,781,503,762,520,727,494,711,447,717,441,637,475,629,474,602,506,591],[490,450,545,450,548,560,520,600,485,600]], products:['pac-lab-stools'], related:{title:'Coordinate with', products:['werksy']}}
    ]
  },
  education: {
    name:'Education', short:'classroom', source:`${SITE}/education/`,
    guide:'Planning considerations for flexible classrooms, active-learning seating, storage and student commons.',
    revised:'2026-12-21', code:'ED',
    drawerNote:'The room is illustrative and shows typical applications. The products listed are real options; confirm models, finishes and lead times with your Cal Ergonomics rep.',
    headline:'Inspire the spaces where minds <em>grow.</em>',
    blurb:'Mobile, nesting and stackable furniture for classrooms that change by the hour.',
    image:'../assets/education-room.webp?v=3', occupied:'../assets/education-room-people.webp?v=3', width:1920, height:1072,
    alt:'A full-width sunlit classroom with a mobile whiteboard, rows of mobile training tables and sage rocking chairs, a bookshelf, cart, acoustic wall panels, stacked chairs, folded nesting tables, a curved sage and rust lounge, swivel chairs and wood study tables by the windows.',
    film:{
      video:'../assets/education-film.mp4?v=2',
      // Phone portrait: its own 9:16 Kling fly-through (15 s take + 13 s continuation).
      phoneVideo:'../assets/education-film-phone.mp4?v=p1', phonePoster:'../assets/education-film-phone.webp?v=p1', poster:'../assets/education-room.webp?v=3', focusX:.5,
      focus:[[0,.4],[.15,.35],[.3,.5],[.45,.55],[.55,.45],[.62,.4],[.72,.38],[.8,.4],[.86,.32],[.92,.72],[1,.5]],
      scroll:860,
      beats:[
        {at:0, title:'Inspire the spaces where minds grow.', text:'A learning space, furnished by Cal Ergonomics.'},
        {at:.06, title:'Flexible classrooms', text:'Mobile training tables and active-learning seating make it easier to shift between lectures and group work.', cta:'Explore classroom seating', spot:'chairs'},
        {at:.42, title:'Libraries & student commons', text:'Modular lounge seating and acoustic wall panels support independent study and small-group collaboration.', cta:'Explore the commons', spot:'lounge'},
        {at:.8, title:'Plan your learning space', text:'Explore the furniture, compare product options and save selections to your project board.', cta:'Compare furniture options'}
      ]
    },
    hotspots:[
      {id:'lighting', zone:'K–12 & university classrooms', label:'Linear lighting', pm:[700,70], maker:'LightCorp', polys:[[120,24,1490,24,1490,40,120,40],[330,94,1370,94,1370,110,330,110]], products:['lc-lighting'], related:{title:'Coordinate with', products:['lc-power']}},
      {id:'storage', zone:'K–12 & university classrooms', label:'Storage & carts', pm:[560,300], at:[570,360], maker:'SurfaceWorks', polys:[[320,156,824,156,824,493,320,493],[853,387,987,387,987,513,853,513]], products:['sw-storage']},
      {id:'stack', zone:'K–12 & university classrooms', label:'Stacking chairs', smooth:true, maker:'OM Seating', pm:[1050,470], at:[1170,660], polys:[[1012,360,1085,360,1095,445,1090,530,1010,530,1010,420]], products:['tibidi']},
      {id:'nesting', zone:'K–12 & university classrooms', label:'Flip-top nesting tables', maker:'SurfaceWorks', pm:[1300,330], polys:[[1100,344,1393,344,1393,505,1150,530,1110,530]], products:['sw-newton'], related:{title:'Related training tables', products:['sw-dewey']}},
      {id:'rows', zone:'K–12 & university classrooms', label:'Training tables', pm:[600,560], maker:'Simii', polys:[[0,549,220,513,433,467,553,444,1060,447,1073,480,1024,513,1020,547,960,620,920,660,307,627,253,627,0,587]], products:['si-training'], related:{title:'Related tables & workstations', products:['si-equals']}},
      {id:'chairs', zone:'K–12 & university classrooms', label:'Active-learning chairs', smooth:true, pm:[400,850], maker:'OM Seating', polys:[[0,581,0,750,131,756,212,720,233,723,241,698,141,695,134,626,198,629,205,643,217,630,260,628,253,700,261,696,259,608],[316,597,330,764,292,915,326,857,376,843,389,860,392,831,397,881,319,938,288,941,279,915,273,962,339,942,427,866,415,782,492,779,473,981,561,938,552,984,589,980,584,720,501,709,478,605],[592,612,601,772,660,801,662,886,575,982,620,957,679,884,670,802,778,803,774,999,808,999,867,910,847,738,784,728,762,621]], products:['om5-active'], related:{title:'Other classroom seating', products:['plot-twist','tibidi']}},
      {id:'acoustic', zone:'Libraries & student commons', label:'Acoustic wall panels', pm:[1000,230], maker:'MergeWorks', polys:[[864,200,1153,200,1153,353,864,353],[0,167,100,167,100,360,0,360]], products:['mw-wall'], related:{title:'Other acoustic solutions', products:['mw-baffles','mw-dividers']}},
      {id:'lounge', zone:'Libraries & student commons', label:'Modular lounge', smooth:true, pm:[1310,580], maker:'Flexxform', polys:[[1198,428,1560,440,1570,470,1520,500,1515,600,1460,590,1340,556,1220,556,1198,520]], products:['ff-modular'], related:{title:'Complementary seating', products:['ff-ottomans','ff-lounge']}},
      {id:'swivel', zone:'Libraries & student commons', label:'Swivel seating', smooth:true, maker:'OM Seating', pm:[1560,560], polys:[[1568,458,1560,490,1544,500,1540,536,1532,547,1534,555,1549,563,1571,566,1658,563,1664,571,1674,569,1681,580,1688,564,1674,566,1673,559,1684,529,1683,502,1689,487,1685,458],[1636,519,1635,562,1647,563,1638,584,1644,598,1662,596,1716,607,1760,604,1782,592,1809,487,1777,485,1747,513,1683,521,1681,503,1689,480,1679,500,1649,508]], products:['plot-twist'], related:{title:'Guest & collaborative alternative', products:['ginny']}},
      {id:'study', zone:'Libraries & student commons', label:'Study & collaboration tables', maker:'StudioWise', pm:[1800,700], polys:[[1650,655,1920,650,1920,1072,1880,1072,1870,820,1720,750,1700,1030,1680,1030,1680,700]], products:['stw-tables'], related:{title:'Café-height alternatives', products:['sw-cafe','si-cafe']}},
      {id:'side', zone:'Libraries & student commons', label:'Side chairs', smooth:true, maker:'OM Seating', pm:[1580,950], at:[1440,930], polys:[[1564,667,1554,672,1596,832,1553,1023,1553,1071,1597,894,1683,949,1682,1019,1694,1032,1710,1028,1745,884,1736,814,1701,732,1586,687]], products:['tibidi'], related:{title:'Task & guest alternative', products:['yes']}}
    ]
  },
  // Spaces below have products and copy but no scene yet. The pipeline
  // (docs/SPACE-PIPELINE.md, step 2) produces their photo, film and hotspots.
  corporate: {
    name:'Corporate & Technology', short:'office', source:`${SITE}/corporate/`, revised:'2026-12-21', code:'CT',
    image:'../office-surface/office.webp?v=acoustic', alt:'A furnished tech office with lounge seating, a round table, panel cubicles, teal Truly chairs, two privacy booths and a felt acoustic ceiling.',
    headline:'Comfort, engineered for <em>performance.</em>',
    blurb:'Task seating, workstations, booths, lounge and acoustics for technology offices.',
    drawerNote:'The office is illustrative and shows typical applications. The products listed are real options; confirm models, finishes and lead times with your Cal Ergonomics rep.',
    groups:[
      {id:'chair', zone:'Open office', label:'Task chairs', maker:'OM Seating', products:['truly'], related:{title:'Other task seating', products:['om5-evolved']}},
      {id:'cubicle', zone:'Open office', label:'Cubicles & workstations', maker:'Sunline', products:['sun-signature'], related:{title:'Coordinate with', products:['mw-desk']}},
      {id:'pod', zone:'Focus & meeting', label:'Privacy booths', maker:'Sunline', products:['sun-booth'], related:{title:'Glass enclosures', products:['sun-glass']}},
      {id:'lounge', zone:'Lounge & social', label:'Lounge seating', maker:'Flexxform', products:['ff-sol'], related:{title:'Related lounge pieces', products:['ff-modular','ff-lounge','ff-ottomans']}},
      {id:'table', zone:'Lounge & social', label:'Tables', maker:'Simii', products:['si-cafe'], related:{title:'Lounge tables', products:['ff-tables']}},
      {id:'acoustic', zone:'Acoustics', label:'Ceiling baffles & cloud', maker:'MergeWorks', products:['mw-baffles'], related:{title:'Coordinate with', products:['mw-wall']}},
      {id:'acoustic-wall', zone:'Acoustics', label:'Acoustic wall panels', maker:'MergeWorks', products:['mw-wall']}
    ]
  },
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
  if (space.hotspots && !space.groups) space.groups = space.hotspots.concat(space.extraGroups || []);
}
window.calProducts = products;
window.calSpaces = spaces;
})();
