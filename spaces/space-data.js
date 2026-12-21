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
  'affirm': {maker:'OM Seating', name:'Affirm', kind:'General task seating', img:img('affirm'), url:om('affirm'), cutout:true,
    text:'General-use ergonomic task chair for admin and reception desks, not rated for 24/7 use.'},
  'pt-paramount': {maker:'OM Seating', name:'PT Paramount', kind:'Executive seating', img:img('pt-paramount'), url:om('pt-paramount'), cutout:true,
    text:'Full ergonomic adjustment in a high-back executive profile for C-suite and boardroom installs.'},
  'pt-247': {maker:'OM Seating', name:'PT 24/7', kind:'24/7 intensive-use seating', img:img('pt-247'), url:om('pt-intensive-use-24-7'), cutout:true,
    text:'Rated for continuous multi-shift use: dispatch, security and hospital nursing stations. Antimicrobial upholstery.'},
  'pt-heavy-duty': {maker:'OM Seating', name:'PT Heavy Duty', kind:'Higher-capacity seating', img:img('pt-heavy-duty'), url:om('pt-intensive-use-heavy-duty'), cutout:true,
    text:'Reinforced task seating for applications that need a higher user-weight rating. Confirm the rating for your configuration with your rep.'},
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
    name:'Healthcare', short:'clinic', source:`${SITE}/healthcare/`,
    headline:'Support the people who <em>care.</em>',
    blurb:'Furniture for patient comfort, clinical work and around-the-clock care.',
    image:'../assets/healthcare-room.webp', occupied:'../assets/healthcare-room-people.webp', width:1920, height:1072,
    alt:'A sunlit clinic lobby with sage-green guest chairs, grey upholstered benches and oak drum tables, a freestanding glass-door privacy booth, a corridor with a nurse station, task chairs and an exam stool, and a white reception desk with monitors on arms in front of an oak slat wall.',
    film:{
      // One continuous Kling 4.0 take (lobby → reception → corridor → nurse
      // station, 30 s) plus a Kling 4.5 return to the lobby (15 s).
      video:'../assets/healthcare-film.mp4', poster:'../assets/healthcare-room.webp', focusX:.6,
      // Phone framing follows the furniture: [film progress, focus x].
      focus:[[0,.74],[.12,.72],[.22,.45],[.33,.3],[.5,.32],[.66,.34],[.8,.4],[.92,.66],[1,.74]],
      scroll:900,
      beats:[
        {at:0, title:'Support the people who care.', text:'A healthcare floor, furnished by Cal Ergonomics.'},
        {at:.09, title:'Patient waiting & reception', text:'Flexxform seating with bleach-cleanable upholstery options, with benches and occasional tables.', cta:'See the waiting-area seating', spot:'lounge'},
        {at:.4, title:'Nurse stations & exam rooms', text:'OM Seating task chairs for multi-shift work, mobile exam stools and a Sunline privacy booth for calls.', cta:'See the clinical seating', spot:'nurse'},
        {at:.72, title:'Plan your healthcare space', text:'Select a piece to compare products, review details and build your project board.', cta:'Explore the clinic'}
      ]
    },
    hotspots:[
      {id:'lounge', zone:'Patient waiting & reception', label:'Waiting-room chairs', maker:'Flexxform', polys:[[47,505,60,492,180,487,205,500,215,560,300,568,330,580,345,630,345,675,338,690,340,765,330,765,320,700,245,705,250,820,238,822,225,712,205,705,200,770,190,770,195,720,80,720,70,700,70,640,60,590],[207,490,220,480,285,477,315,490,325,545,430,545,440,560,447,610,447,650,445,705,438,705,432,655,380,660,378,750,368,750,362,660,300,662,292,735,285,735,290,660,345,640,345,630,330,580,300,568,215,560],[1261,515,1238,858,1253,853,1260,743,1291,762,1298,918,1312,916,1312,771,1556,767,1561,910,1578,912,1571,636,1495,603,1481,515],[1698,509,1689,522,1694,616,1706,611,1781,635,1793,789,1805,789,1800,653,1860,649,1881,634,1919,629,1919,551,1899,510,1857,504],[1673,771,1649,1071,1680,1071,1685,975,1785,1071,1843,1071,1825,840,1797,814,1715,773]], products:['ff-lounge','ff-ottomans']},
      {id:'bench', zone:'Patient waiting & reception', label:'Bench seating', maker:'Flexxform', polys:[[697,693,510,684,246,818,238,945,255,1030,274,1025,282,975,496,978,503,1031,520,1033,538,963,596,901,605,920,627,910,633,863,671,821,688,838],[1106,555,1104,611,1116,666,1122,667,1131,706,1243,707,1254,590,1210,554]], products:['ff-benches','ff-modular']},
      {id:'table', zone:'Patient waiting & reception', label:'Occasional tables', maker:'Flexxform', polys:[[1576,712,1640,700,1700,698,1760,702,1792,716,1790,890,1740,908,1660,910,1600,900,1576,888],[440,604,480,600,506,610,506,712,480,724,445,728,440,690],[137,731,46,722,45,729,20,727,0,734,0,965,91,946,125,931,144,911,144,737]], products:['ff-tables']},
      {id:'reception', zone:'Patient waiting & reception', label:'Monitor arms & power', maker:'Lone Star Ergo', polys:[[1397,367,1522,367,1522,419,1397,419],[1686,367,1772,367,1772,419,1686,419]], products:['ls-arms','ls-power','ls-cables','ls-bases']},
      {id:'nurse', zone:'Nurse stations & exam rooms', label:'Clinical task seating', maker:'OM Seating', polys:[[844,542,841,553,821,559,821,568,815,569,808,581,799,586,797,608,804,608,805,593,817,595,818,583,838,586,842,591,855,594,854,604,857,607,864,604,865,570,845,553],[878,424,848,428,837,437,836,535,846,532,849,526,871,523,880,509,887,509,891,518,900,517,899,510,896,515,889,514,889,496,888,502,876,503,871,493,876,479,867,473,867,461,876,459,878,465,892,461,897,470,900,458,872,453]], products:['pt-247','pt-heavy-duty','affirm']},
      {id:'stool', zone:'Nurse stations & exam rooms', label:'Exam stools', maker:'OM Seating', polys:[[642,586,662,579,720,579,741,588,740,606,700,612,700,690,732,692,770,700,778,712,740,716,738,730,724,730,700,712,672,712,640,708,646,698,686,690,686,612,644,606]], products:['ce2','pac-lab-stools']},
      {id:'guest', zone:'Nurse stations & exam rooms', label:'Clinic guest chairs', maker:'OM Seating', polys:[[956,428,940,442,941,513,980,510,983,514,986,508,988,453,983,449,981,457,973,459,966,448,955,448,953,438,956,435,969,434,969,429],[1050,448,1050,514,1058,514,1061,511,1103,511,1103,489,1101,499,1094,499,1090,491,1091,484,1100,483,1083,480,1084,472,1092,472,1097,467,1071,467,1057,463,1054,447]], products:['ginny','yes']},
      {id:'booth', zone:'Privacy & wayfinding', label:'Privacy booth', maker:'Sunline', polys:[[432,202,470,192,612,190,640,196,690,214,704,248,702,652,690,668,640,684,610,676,436,668]], products:['sun-booth']}
    ],
    // On the spec sheet and board but not pictured in the room.
    extraGroups:[
      {id:'wayfinding', zone:'Privacy & wayfinding', label:'Wayfinding & ADA signage', maker:'People Signs', products:['ps-wayfinding','ps-branding']}
    ]
  },
  labs: {
    name:'Laboratories & Technical / ESD', short:'lab', source:`${SITE}/labs/`,
    headline:'Engineered for precision and <em>discovery.</em>',
    blurb:'Erfi technical benching and lab seating for R&D, biotech, testing and ESD work.',
    image:'../assets/labs-room.webp', width:1920, height:1072,
    alt:'A lab with an orange lab stool at a grey height-adjustable bench with a monitor arm, overhead shelf with lab devices and LED light, and a row of workstations with blue drawer pedestals by the windows.',
    film:{
      video:'../assets/labs-film.mp4', phoneVideo:'../assets/labs-film-phone.mp4', poster:'../assets/labs-room.webp', focusX:.72,
      beats:[
        {title:'Engineered for precision and discovery.', text:'A technical lab, furnished by Cal Ergonomics.'},
        {title:'The workbench', text:'Erfi elneos connect with elneos six devices, LightCorp task light and a Lone Star monitor arm. OM Seating PAC® stool.'},
        {title:'R&D & assembly', text:'Erfi ABZ workstations with mobile pedestals, MergeWorks desk dividers and Werksy stools.'},
        {title:'Plan your lab', text:'Explore the lab below. Every piece opens its catalogue.'}
      ]
    },
    hotspots:[
      {id:'abz', zone:'R&D & hardware engineering', label:'ABZ workstations', maker:'Erfi', polys:[[875,345,1255,345,1255,600,1115,622,965,626,910,600,885,575]], products:['erfi-abz','erfi-lab','erfi-test']},
      {id:'dividers', zone:'R&D & hardware engineering', label:'Desk dividers', maker:'MergeWorks', polys:[[875,345,995,345,995,425,875,425],[1022,345,1145,345,1145,425,1022,425]], products:['mw-desk','mw-dividers']},
      {id:'werksy', zone:'R&D & hardware engineering', label:'Task stools', maker:'OM Seating', polys:[[808,405,880,405,886,566,805,566]], products:['werksy','pac-lab-stools']},
      {id:'light', zone:'Lighting & power', label:'Task lighting', maker:'LightCorp', polys:[[1236,165,1850,12,1850,240,1325,300,1236,300]], products:['lc-lighting','lc-accessories']},
      {id:'devices', zone:'Electronics & testing', label:'elneos six devices', maker:'Erfi', polys:[[1395,122,1615,122,1615,255,1395,255]], products:['erfi-six','erfi-test']},
      {id:'power', zone:'Lighting & power', label:'Power modules', maker:'LightCorp', polys:[[1345,380,1440,380,1440,432,1345,432],[1720,395,1845,395,1845,466,1720,466]], products:['lc-power','ls-power']},
      {id:'arm', zone:'Electronics & testing', label:'Monitor arms', maker:'Lone Star Ergo', polys:[[1418,308,1640,308,1640,516,1515,516,1418,456]], products:['ls-arms','ls-cables']},
      {id:'bench', zone:'Electronics & testing', label:'elneos connect bench', maker:'Erfi', polys:[[1078,482,1870,560,1870,615,1520,626,1340,600,1225,560,1078,506]], products:['erfi-connect','erfi-didactic']},
      {id:'stool', zone:'Lab seating', label:'Lab stools', maker:'OM Seating', polys:[[1106,472,1215,472,1376,650,1380,692,1290,702,1396,932,1250,976,1100,932,1155,700,1126,690]], products:['pac-lab-stools','ce2']}
    ]
  },
  education: {
    name:'Education', short:'classroom', source:`${SITE}/education/`,
    headline:'Inspire the spaces where minds <em>grow.</em>',
    blurb:'Mobile, nesting and stackable furniture for classrooms that change by the hour.',
    image:'../assets/education-room.webp', width:1920, height:1072,
    alt:'A sunlit classroom with rows of mobile training tables and sage rocking chairs, a bookshelf, cart, acoustic wall panels, stacked chairs, folded nesting tables, a curved sage and rust lounge, swivel chairs and wood study tables by the windows.',
    film:{
      video:'../assets/education-film.mp4', phoneVideo:'../assets/education-film-phone.mp4', poster:'../assets/education-room.webp', focusX:.62,
      beats:[
        {title:'Inspire the spaces where minds grow.', text:'A learning space, furnished by Cal Ergonomics.'},
        {title:'K–12 & university classrooms', text:'OM5 Active® rocking chairs at Simii mobile training tables.'},
        {title:'Libraries & student commons', text:'Flexxform modular lounge, Plot Twist® chairs, Newton nesting tables, Tibidi® stacking chairs and MergeWorks acoustics.'},
        {title:'Plan your learning space', text:'Explore the classroom below. Every piece opens its catalogue.'}
      ]
    },
    hotspots:[
      {id:'lighting', zone:'K–12 & university classrooms', label:'Linear lighting', maker:'LightCorp', polys:[[582,16,1500,16,1500,44,582,44],[582,90,1370,90,1370,112,582,112]], products:['lc-lighting','lc-power']},
      {id:'storage', zone:'K–12 & university classrooms', label:'Storage & carts', maker:'SurfaceWorks', polys:[[583,155,825,155,825,440,583,440],[855,365,988,365,988,445,855,445]], products:['sw-storage']},
      {id:'acoustic', zone:'Libraries & student commons', label:'Acoustic wall panels', maker:'MergeWorks', polys:[[860,200,1155,200,1155,350,860,350]], products:['mw-wall','mw-baffles','mw-dividers']},
      {id:'stack', zone:'K–12 & university classrooms', label:'Stacking chairs', maker:'OM Seating', polys:[[1010,355,1095,355,1095,520,1015,520]], products:['tibidi','yes']},
      {id:'nesting', zone:'K–12 & university classrooms', label:'Flip-top nesting tables', maker:'SurfaceWorks', polys:[[1100,345,1395,345,1395,455,1200,460,1200,530,1100,530]], products:['sw-newton','sw-dewey']},
      {id:'lounge', zone:'Libraries & student commons', label:'Modular lounge', maker:'Flexxform', polys:[[1198,420,1660,435,1640,600,1500,600,1440,570,1340,556,1210,556]], products:['ff-modular','ff-ottomans','ff-lounge']},
      {id:'swivel', zone:'Libraries & student commons', label:'Swivel chairs', maker:'OM Seating', polys:[[1530,456,1690,456,1690,600,1640,660,1525,640],[1640,480,1810,480,1790,650,1660,700]], products:['plot-twist','ginny']},
      {id:'rows', zone:'K–12 & university classrooms', label:'Training tables', maker:'Simii', polys:[[583,440,1070,450,1072,660,1010,780,920,990,880,990,900,660,790,650,583,580]], products:['si-training','si-equals']},
      {id:'study', zone:'Libraries & student commons', label:'Study tables', maker:'StudioWise', polys:[[1648,652,1920,652,1920,1072,1750,1072,1690,1030,1690,720]], products:['stw-tables','sw-cafe','si-cafe']},
      {id:'side', zone:'Libraries & student commons', label:'Side chairs', maker:'OM Seating', polys:[[1555,665,1700,700,1760,820,1920,840,1920,1072,1560,1072]], products:['tibidi','yes']},
      {id:'chairs', zone:'K–12 & university classrooms', label:'OM5 Active® chairs', maker:'OM Seating', polys:[[590,608,770,608,850,740,870,920,800,1010,640,1000,583,960],[720,522,862,522,862,600,720,600]], products:['om5-active','tibidi','plot-twist']}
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
  if (space.hotspots && !space.groups) space.groups = space.hotspots.concat(space.extraGroups || []);
}
window.calProducts = products;
window.calSpaces = spaces;
})();
