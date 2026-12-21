# Family list = cards on cal-ergonomics.com/manufactures/<maker>/ (Artur: "these are all the products").
import re
F=[]
MAKERS={'MergeWorks','Flexxform','Simii','SurfaceWorks','StudioWise','Erfi','Lone Star Ergo','LightCorp','People Signs','Sunline','August Berres','ShadowSpec','Contour Design','OM Seating'}
def fam(id,maker,name,cat,src,find=None,**kw):
    if name in MAKERS and maker not in MAKERS: maker,name=name,maker
    F.append(dict(id=id,maker=maker,name=name,cat=cat,src=src,find=find,**kw))
# ---- MergeWorks
MW='https://mergeworks.com/products/'
for id,n,cat,p in [('echodeco-beam-baffles','EchoDeco® Beam Baffles','Acoustics','acoustic-solutions/echodeco-beam-baffles/'),('echolayer-wall-panels','EchoLayer™ Wall Panels','Acoustics','acoustic-solutions/echolayer-wall-panel/'),('echodeco-wall-panels','EchoDeco® Wall Panels','Acoustics','acoustic-solutions/echodeco-wall-panels/'),('echodeco-clouds','EchoDeco® Clouds','Acoustics','acoustic-solutions/echodeco-clouds/'),('echodeco-mosaic-tiles','EchoDeco® Mosaic Tiles','Acoustics','acoustic-solutions/echodeco-mosaic-tiles/'),('enclave-desk-dividers','Enclave® Desk Dividers','Privacy & division','desk-divider-panels/enclave-desk-dividers/'),('echowrap-desk-dividers','EchoWrap® Midtown™ Desk Dividers','Privacy & division','desk-divider-panels/echowrap-desk-dividers/'),('switchit-desk-dividers','SwitchIT® Desk Dividers','Privacy & division','desk-divider-panels/switchit-desk-dividers/'),('cubicle-extenders','Cubicle Extender Panels','Privacy & division','stackers/'),('villa-wall','Villa Wall™','Privacy & division','room-divider-panels/villa-wall/'),('fold-n-roll-villa-wall','Fold-N-Roll Villa Wall™','Privacy & division','room-divider-panels/fold-n-roll-villa-wall/'),('urban-wall','Urban Wall® Room Dividers','Privacy & division','room-divider-panels/urban-wall-room-dividers/'),('notch-wall','Notch Wall®','Privacy & division','room-divider-panels/notch-wall/'),('glass-boards','Glass Boards','Display boards','dry-erase-boards/glass-boards/'),('trubrite-whiteboards','Charter™ TruBrite™ Whiteboards','Display boards','dry-erase-boards/trubrite-whiteboards/'),('fabric-tackboards','Fabric Tackboards','Display boards','wall-mounted-fabric-tackboards/'),('mergeworks-custom','MergeWorks Custom Solutions','Acoustics','custom-solutions/')]:
    fam(id,'MergeWorks',n,cat,MW+p)
# ---- Flexxform
FX='https://www.flexxform.co/browse/'
for id,n,p in [('flexxform-modular','Modular seating','modular'),('flexxform-lounge','Lounge seating','lounge'),('flexxform-benches','Benches','benches'),('flexxform-ottomans','Ottomans & poufs','ottomans-and-poufs'),('flexxform-occasional','Occasional tables','occasional-tables')]:
    fam(id,'Flexxform',n,'Lounge & soft seating' if 'occasional' not in id else 'Tables',FX+p,find=r'flexxform\.co/products/')
fam('flexxform-customs','Flexxform Customs','Flexxform','Lounge & soft seating','https://www.flexxform.co/customizations')
# ---- Simii (Shopify collections)
SI='https://simiidesign.com'
fam('simii-training','Training & nesting tables','Simii','Tables',SI+'/pages/training-education',find='shopify:park,wake')
fam('simii-equals','Equals tables & desks','Simii','Tables',SI+'/collections/equals-tables-desks',find='shopify:equals-tables-desks')
fam('simii-meeting','Conference & meeting tables','Simii','Tables',SI+'/pages/meeting-collaboration',find='shopify:new-house,trellex,goldilox-tables')
fam('simii-benching','Equals linear benching','Simii','Workstations & systems',SI+'/collections/equals-linear-tables',find='shopify:equals-linear-tables')
fam('simii-cafe','Café & communal tables','Simii','Tables',SI+'/pages/cafe-hospitality',find='shopify:basalto')
# ---- SurfaceWorks
SW='https://www.surfaceworks.us/product-categories/'
for id,n,p in [('sw-training','Training & flip-top tables','training-tables'),('sw-conference','Conference & executive tables','conference-tables'),('sw-media','Media & collaboration tables','media-tables'),('sw-cafe','Café & hospitality tables','cafe-dining'),('sw-storage','Storage, carts & lecterns','storage')]:
    fam(id,'SurfaceWorks',n,'Tables' if id!='sw-storage' else 'Storage',SW+p,find=r'surfaceworks\.us/products/')
fam('sw-height-adjustable','Height-adjustable tables','SurfaceWorks','Tables','https://www.surfaceworks.us/search?query=height+adjustable',find=r'surfaceworks\.us/products/')
# ---- StudioWise
SD='https://studiowisedesign.com/products/'
fam('studiowise-conference','Conference tables','StudioWise','Tables',SD+'conference/',find=r'studiowisedesign\.com/product/[a-z-]+-conference/')
fam('studiowise-dining','Dining tables','StudioWise','Tables',SD+'dining/',find=r'studiowisedesign\.com/product/[a-z-]+-dining/')
fam('studiowise-desks','Executive desks','StudioWise','Desks','https://cal-ergonomics.com/manufactures/studio-wise/')
fam('studiowise-team','Team & mobile tables','StudioWise','Tables',SD+'team/',find=r'studiowisedesign\.com/product/[a-z-]+-(team|mobile)/')
fam('studiowise-exterior','Exterior collections','StudioWise','Outdoor','https://studiowisedesign.com/exterior-surface/')
fam('studiowise-surfaces','Custom surfaces','StudioWise','Tables','https://studiowisedesign.com/product/finish-samples/')
# ---- Erfi
EF='https://www.erfi.de/en/products/'
fam('erfi-elneos-connect','elneos connect','Erfi','Lab & technical',EF+'workstation-systems/elneos-connect/',sub=[EF+'workstation-systems/elneos-connect/work-surfaces/',EF+'workstation-systems/elneos-connect/profile-system/',EF+'workstation-systems/elneos-connect/lighting-system/',EF+'workstation-systems/elneos-connect/connector/'])
fam('erfi-elneos-six','elneos six','Erfi','Lab & technical',EF+'measuring-and-test-equipment/elneos-six/',sub=[EF+'measuring-and-test-equipment/elneos-six/elneos-six-device-groups/',EF+'measuring-and-test-equipment/basic/',EF+'measuring-and-test-equipment/acto/'])
fam('erfi-test-analysis','Test & analysis systems','Erfi','Lab & technical',EF+'test-and-analysis-systems/',sub=[EF+'test-and-analysis-systems/canclass-compact-tester-combined-testing-device/',EF+'test-and-analysis-systems/manual-testers/'])
fam('erfi-abz','ABZ system','Erfi','Lab & technical',EF+'workstation-systems/abz/')
fam('erfi-didactic','Didactic system','Erfi','Lab & technical',EF+'didactic-systems/',sub=[EF+'didactic-systems/learning-fields/',EF+'didactic-systems/automation-technology/'])
fam('erfi-orgatower','elneos Orgatower','Erfi','Lab & technical','https://www.erfi.de/en/organizational-cabinets-elneos-orgatower/')
# ---- Lone Star Ergo
LS='https://www.lonestarergo.com/'
fam('lse-height-adjustable','Height-adjustable bases','Lone Star Ergo','Desks',LS+'height-adj-tables',sub=[LS+'alamo-series',LS+'pronto-series'])
fam('lse-monitor-arms','Monitor arms','Lone Star Ergo','Ergonomic accessories',LS+'monitor-arms',sub=[LS+'single-monitor-arm',LS+'dual-monitor-arm'])
fam('lse-cable','Cable management','Lone Star Ergo','Power & cable',LS+'cable-management',sub=[LS+'spinew',LS+'trough-w'])
fam('lse-power','Desktop power','Lone Star Ergo','Power & cable',LS+'desktop-power',sub=[LS+'dt-power-2b',LS+'dt-power-3b'])
# ---- LightCorp
LC='https://www.lightcorp.com/categories/'
fam('lightcorp-lighting','Task & under-shelf lighting','LightCorp','Lighting',LC+'lighting/',find=r'lightcorp\.com/products/[a-z0-9-]+/?$')
fam('lightcorp-power','Power units','LightCorp','Power & cable',LC+'power-units/',find=r'lightcorp\.com/products/[a-z0-9-]+/?$')
fam('lightcorp-accessories','Desk accessories','LightCorp','Ergonomic accessories',LC+'accessories-by-most-modest/',find=r'lightcorp\.com/products/[a-z0-9-]+/?$')
# ---- People Signs
PS='https://peoplesigns.com/'
fam('ps-wayfinding','Wayfinding & ADA signage','People Signs','Signage',PS+'wayfinding/',sub=[PS+'standard-sign-series/',PS+'core-building-and-regulatory-signs'])
fam('ps-branding','Branding & identity','People Signs','Signage',PS+'branding/')
fam('ps-recognition','Donor & recognition displays','People Signs','Signage',PS+'recognition/')
fam('ps-experiential','Experiential graphics','People Signs','Signage',PS+'corporate-communication/')
# ---- Sunline (site blocks crawlers: Cal page content)
SU='https://sunlineoffice.com/'
for id,n,cat in [('sunline-signature','Sunline Signature panel system','Workstations & systems'),('sunline-select','Sunline Select panel system','Workstations & systems'),('sunline-synergy','Sunline Synergy glass walls','Privacy & division'),('sunline-serenity','Sunline Serenity privacy booths','Booths & pods'),('sunline-seating','Sunline seating','Seating'),('sunline-accessories','Sunline panel accessories','Workstations & systems')]:
    fam(id,'Sunline',n,cat,SU)
# ---- August Berres
AB='https://www.augustberres.com/'
fam('ab-c-power','C-Power','August Berres','Power & cable',AB+'c-power')
fam('ab-respond','Respond! battery-powered furniture','August Berres','Desks',AB+'August-Berres-Respond-Specs')
fam('ab-campfire','CampFire multi-user desks','August Berres','Desks',AB+'multi-user-table')
fam('ab-juce','Juce power delivery','August Berres','Power & cable',AB+'power-system')
# ---- ShadowSpec
fam('shadowspec-unity','Unity umbrellas','ShadowSpec','Outdoor','https://www.shadowspec.com/products/shadowspec-unity',find='shopify1:shadowspec-unity')
fam('shadowspec-serenity','Serenity umbrellas','ShadowSpec','Outdoor','https://www.shadowspec.com/products/shadowspec-serenity',find='shopify1:shadowspec-serenity')
# ---- Contour Design
CD='https://www.contourdesign.com/products/'
fam('contour-rollermouse','RollerMouse','Contour Design','Ergonomic accessories','https://www.contourdesign.com/',find='contourpages:rollermouse-red,rollermouse-red-plus,rollermouse-pro3,travel-kit-rollermouse-red,ultimate-work-station-rollermouse-pro,rollermouse-pro-vegan-leather-slim,rollermouse-pro-vegan-leather-regular,rollermouse-pro-vegan-leather-extended,rollermouse-go,rollermouse-go-rollermouse-go-dock')
