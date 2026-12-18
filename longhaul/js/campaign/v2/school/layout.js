// Westhaven High School — the plan (sheet A-1, 26 Nov 2026). Site-local metres: +x east, +z north, the front faces
// south (−z) onto the front cross street. Finished floor y = 0. Everything that places geometry, people or story
// beats reads its coordinates from here.
//
// One storey ("There isn't another floor"): an 84 m east–west block with a 3 m corridor down its length; the foyer
// in the middle (reception window + the timetable board on its west wall); the west corridor of classrooms ending in
// a full-height window (Room 9 is the last door before it, the south-west corner room); the east corridor ("the other
// corridor") with the canteen, kitchen and the resource library (its courtyard door at the east end). The courtyard
// in front, the group's picnic table under the mesquite south of Room 9's windows, the east gate and bus stop.

export const CAMPUS={x0:-65.5,x1:65.5,z0:-50.5,z1:50.5};          // the whole block, kerb to kerb
export const WALK=2.5;                                            // public sidewalk inside the kerb
export const FENCE={x0:-62.5,x1:62.5,z0:-47.5,z1:47.5,busX:60,busZ0:-28,busZ1:-12};   // the fence steps in at the bus stop
export const H={ceil:2.95,corr:2.8,wall:3.9,parapet:4.45,foyerRoof:5.7,gym:7.4,canteen:4.6};
export const EXT=.3,INT=.2;                                       // wall thicknesses
export const MAIN={x0:-42,x1:42,z0:-4,z1:16};
export const CORR={z0:4.4,z1:7.6};                                // corridor wall centre lines
export const FOYER={x0:-7,x1:7,z0:-4,z1:16};
export const VEST={x0:-4,x1:4,z0:-7.2,z1:-4};
export const CANOPY={x0:-6.5,x1:6.5,z0:-11.5,z1:-7.2};
export const CANTEEN={x0:7,x1:30,z0:7.6,z1:26};
export const KITCHEN={x0:30,x1:42,z0:7.6,z1:16};
export const GYM={x0:-40,x1:-14,z0:24,z1:44};
export const WALKWAY=[[0,16],[0,30],[-14,30]];                    // covered walk from the foyer's back doors to the gym

// rooms: id, name, x0,x1,z0,z1 (wall centre lines / outer faces), floor finish, ceiling height
export const ROOMS=[
 {id:'room9',name:'Room 9',sub:'History · O. Bell',x0:-42,x1:-30.5,z0:-4,z1:4.4,floor:'vct',tint:0xd9d3c4},
 {id:'room11',name:'Room 11',sub:'English',x0:-30.5,x1:-19,z0:-4,z1:4.4,floor:'vct',tint:0xd6d0c0},
 {id:'office',name:'Main Office',x0:-19,x1:-7,z0:-4,z1:4.4,floor:'carpet',tint:0x8a8f86},
 {id:'lounge',name:'Teachers',x0:7,x1:14,z0:-4,z1:4.4,floor:'vct',tint:0xcfc8b4},
 {id:'room5',name:'Room 5',sub:'Art',x0:14,x1:22,z0:-4,z1:4.4,floor:'vct',tint:0xc9c3b3},
 {id:'library',name:'Resource Library',x0:22,x1:42,z0:-4,z1:4.4,floor:'carpet',tint:0x7d8c99},
 {id:'room8',name:'Room 8',sub:'Mathematics',x0:-42,x1:-30.5,z0:7.6,z1:16,floor:'vct',tint:0xd6d0c0},
 {id:'room10',name:'Room 10',sub:'Science',x0:-30.5,x1:-19,z0:7.6,z1:16,floor:'vct',tint:0xdedad0},
 {id:'girls',name:'Girls',x0:-19,x1:-15,z0:7.6,z1:16,floor:'vct',tint:0xc7d0cc},
 {id:'boys',name:'Boys',x0:-15,x1:-11,z0:7.6,z1:16,floor:'vct',tint:0xc7ccd0},
 {id:'custodian',name:'Custodian',x0:-11,x1:-7,z0:7.6,z1:16,floor:'vct',tint:0xb8b3a6},
 {id:'canteen',name:'Canteen',x0:7,x1:30,z0:7.6,z1:26,floor:'vct',tint:0xd8cfb8},
 {id:'kitchen',name:'Kitchen',x0:30,x1:42,z0:7.6,z1:16,floor:'vct',tint:0xc9ccc6},
 {id:'corrW',name:'West corridor',x0:-42,x1:-7,z0:4.4,z1:7.6,floor:'vct',tint:0xd8d1bf},
 {id:'corrE',name:'East corridor',x0:7,x1:42,z0:4.4,z1:7.6,floor:'vct',tint:0xd8d1bf},
 {id:'foyer',name:'Foyer',x0:-7,x1:7,z0:-4,z1:16,floor:'terrazzo',tint:0xffffff},
 {id:'vestibule',name:'Vestibule',x0:-4,x1:4,z0:-7.2,z1:-4,floor:'rubber',tint:0x5a5f5c},
 {id:'gym',name:'Gymnasium',x0:-40,x1:-14,z0:24,z1:44,floor:'gymfloor',tint:0xffffff},
];
// interior volumes for "am I indoors" (lights, ambience): [x0,x1,z0,z1]
export const INDOORS=[[MAIN.x0,MAIN.x1,MAIN.z0,MAIN.z1],[VEST.x0,VEST.x1,VEST.z0,VEST.z1],[CANTEEN.x0,CANTEEN.x1,CANTEEN.z0,CANTEEN.z1],[GYM.x0,GYM.x1,GYM.z0,GYM.z1]];

// Doors. key → the door's id suffix (school-tour ROUTE_DOORS match ':history', ':entry:', ':library').
// wall: 'x' runs along x at z=at.z; 'z' runs along z at x=at.x. w: clear width. pair: double leaves.
// swing: +1 opens toward +z (wall x) / +x (wall z), −1 the other way. style: storefront | classroom | steel | wood
export const DOORS=[
 {key:'entry',wall:'x',x:0,z:VEST.z0,w:2.4,pair:true,style:'storefront',name:'front entrance doors'},
 {key:'entry:in',wall:'x',x:0,z:VEST.z1,w:2.4,pair:true,style:'storefront',name:'inner entrance doors'},
 {key:'history',wall:'x',x:-39.55,z:CORR.z0,w:.95,swing:-1,style:'classroom',name:'Room 9 door',room:'room9'},
 {key:'room11',wall:'x',x:-21.4,z:CORR.z0,w:.95,swing:-1,style:'classroom',name:'Room 11 door',room:'room11'},
 {key:'office',wall:'z',x:FOYER.x0,z:2.75,w:.95,swing:-1,style:'storefront',name:'Main Office door',room:'office'},
 {key:'principal',wall:'x',x:-15.6,z:.3,w:.9,swing:-1,style:'wood',name:"Principal's door"},
 {key:'room8',wall:'x',x:-33.2,z:CORR.z1,w:.95,swing:1,style:'classroom',name:'Room 8 door',room:'room8'},
 {key:'room10',wall:'x',x:-22,z:CORR.z1,w:.95,swing:1,style:'classroom',name:'Room 10 door',room:'room10'},
 {key:'girls',wall:'x',x:-17,z:CORR.z1,w:.9,swing:1,style:'steel',name:'Girls restroom door',room:'girls'},
 {key:'boys',wall:'x',x:-13,z:CORR.z1,w:.9,swing:1,style:'steel',name:'Boys restroom door',room:'boys'},
 {key:'custodian',wall:'x',x:-9,z:CORR.z1,w:.9,swing:1,style:'steel',name:'Custodian door',room:'custodian'},
 {key:'lounge',wall:'x',x:10.2,z:CORR.z0,w:.95,swing:-1,style:'classroom',name:"Teachers' lounge door",room:'lounge'},
 {key:'room5',wall:'x',x:18,z:CORR.z0,w:.95,swing:-1,style:'classroom',name:'Room 5 door',room:'room5'},
 {key:'resources',wall:'x',x:25.6,z:CORR.z0,w:1.8,pair:true,style:'storefront',name:'library doors',room:'library'},
 {key:'library',wall:'x',x:38.6,z:MAIN.z0,w:1.1,swing:1,style:'storefront',name:'east library door',room:'library'},
 {key:'kitchen',wall:'x',x:36,z:CORR.z1,w:.95,swing:1,style:'steel',name:'Kitchen door',room:'kitchen'},
 {key:'kitchen-yard',wall:'x',x:39.5,z:KITCHEN.z1,w:1.1,swing:1,style:'steel',name:'Kitchen yard door'},
 {key:'east',wall:'z',x:MAIN.x1,z:6,w:1.9,pair:true,style:'storefront',name:'east corridor doors'},
 {key:'back',wall:'x',x:0,z:MAIN.z1,w:2,pair:true,style:'storefront',name:'foyer back doors'},
 {key:'gym',wall:'z',x:GYM.x1,z:30,w:2,pair:true,style:'steel',name:'gym doors'},
];
// open doorways (no leaf): the canteen off the corridor, the corridor mouths
export const OPENINGS=[
 {wall:'x',x:12,z:CORR.z1,w:2.2},{wall:'x',x:24.5,z:CORR.z1,w:2.2},
];
// windows: wall, position, width, sill, head. south = courtyard side.
const SW=(x,w=2.8)=>({wall:'x',z:MAIN.z0,x,w,sill:.95,head:2.55});
export const WINDOWS=[
 SW(-39.2,3),SW(-33.6,3),                                      // Room 9, south (the courtyard)
 {wall:'z',x:MAIN.x0,z:-1.9,w:3.2,sill:.85,head:2.55},           // Room 9, the west window by the window seat
 {wall:'z',x:MAIN.x0,z:6,w:2.9,sill:0,head:2.75,big:true},         // the big window at the end of the west corridor
 SW(-27.8),SW(-22.2),                                            // Room 11
 SW(-16.6,2.4),SW(-11.2,3),                                      // office
 SW(10.5,2.4),SW(18,3),                                          // lounge, Room 5
 SW(25.8,3.2),SW(30.6,3.2),SW(34.8,3),                           // library
 {wall:'z',x:MAIN.x1,z:-.2,w:3.4,sill:.95,head:2.55},            // library, east
 {wall:'x',z:MAIN.z1,x:-39,w:2.6,sill:.95,head:2.55},{wall:'x',z:MAIN.z1,x:-33.6,w:2.6,sill:.95,head:2.55},     // Room 8
 {wall:'z',x:MAIN.x0,z:12,w:3,sill:.95,head:2.55},
 {wall:'x',z:MAIN.z1,x:-27.8,w:2.6,sill:.95,head:2.55},{wall:'x',z:MAIN.z1,x:-22,w:2.6,sill:.95,head:2.55},     // Room 10
 {wall:'x',z:MAIN.z1,x:-17,w:1.2,sill:1.7,head:2.4},{wall:'x',z:MAIN.z1,x:-13,w:1.2,sill:1.7,head:2.4},        // restrooms (high)
 {wall:'x',z:MAIN.z1,x:38,w:2,sill:1.2,head:2.4},                                                            // kitchen
 {wall:'z',x:MAIN.x1,z:12,w:2,sill:1.2,head:2.4},
 // the canteen: a band of tall windows on its north and east walls
 ...[9.6,13.2,16.8,20.4,24,27.6].map(x=>({wall:'x',z:CANTEEN.z1,x,w:2.8,sill:1.1,head:3.3})),
 ...[18.4,21.8,24.6].map(z=>({wall:'z',x:CANTEEN.x1,z,w:2.4,sill:1.1,head:3.3})),
 // foyer: storefront either side of the vestibule, clerestory band above the roof line
 {wall:'x',z:FOYER.z0,x:-5.6,w:2.4,sill:.4,head:2.75},{wall:'x',z:FOYER.z0,x:5.6,w:2.4,sill:.4,head:2.75},
];

// Room 9 (history). Students face the whiteboard on the north (corridor) wall, +z. Windows south and west.
// Seat ids match classmates.js: r{row}c{col}, plus the back-row pair by the west window.
export const ROOM9={
 inner:{x0:-41.7,x1:-30.6,z0:-3.7,z1:4.3},
 board:{x:-35.6,y:1.55,z:4.29,w:4.2,h:1.25},
 teacher:{x:-32.4,z:2.85},                           // Orin's desk, front right
 orin:[-35.4,3.4],                                    // where Orin stands to teach (faces the class, −z)
 cabinet:{x:-30.62,z:-2.75,w:1.8,h:2.05},              // the map cabinet in the back corner of the east wall, doors face −x
                                                       // (hinged at its south end, so the open door lies along the back wall)
 deskRows:[2.3,1.0,-.3,-1.6],                          // desk z per row r0 (front) … r3 (back)
 deskCols:[-37.3,-35.6,-33.9,-32.2],                   // desk x per column c0 … c3
 window:{x:-40.75,z:-1.6},grevyn:{x:-39.45,z:-1.6},    // the back pair by the west window (desk positions)
 chairBack:.62,                                        // chair centre this far behind (−z) its desk
};
// every chair: {id, x, z} (building-local); sitters face +z
export function room9Seats(){
 const out=[];
 ROOM9.deskRows.forEach((z,r)=>ROOM9.deskCols.forEach((x,c)=>out.push({id:'r'+r+'c'+c,x,z:z-ROOM9.chairBack,dx:x,dz:z})));
 for(const id of ['window','grevyn']){const d=ROOM9[id];out.push({id,x:d.x,z:d.z-ROOM9.chairBack,dx:d.x,dz:d.z});}
 return out;
}

// the foyer's fixtures
export const TIMETABLE={x:-6.86,y:1.5,z:10.9};        // cork board on the foyer west wall, read from +x
export const RECEPTION={x:FOYER.x0,z0:-2.9,z1:.6};     // the service window in the foyer's west wall
// the library resource desk (students' side is −z)
export const RESOURCE_DESK={x0:33.4,x1:37.8,z:2.0};
// the group's picnic table under the mesquite, and the tree
export const BENCH_TABLE={x:-34,z:-13.6};
export const MESQUITE={x:-37.6,z:-16.8};
// east gate, bus shelter and the 14:50 sign
export const EAST_GATE={x:FENCE.busX,z:-20,w:2.4};
export const BUS_SIGN={x:64.75,z:-17.6};
export const BUS_SHELTER={x0:61.6,x1:63.5,z0:-26,z1:-21.6};
// grounds
export const PARKING={x0:-62,x1:-47,z0:-42,z1:16};
export const COURTYARD={x0:-46,x1:46,z0:-32,z1:-4};
export const FRONT_WALK={x0:-2.75,x1:2.75,z0:-47.5,z1:-11.5};
export const RAMADA={x0:-24,x1:-8,z0:-24,z1:-17};
export const COURTS={x0:4,x1:30,z0:30,z1:46};
export const FIELD={x0:46,x1:61,z0:-4,z1:45};
export const SERVICE={x0:30,x1:42,z0:16,z1:24};
export const FLAGPOLE={x:7,z:-36};

// people
export const OFFICE={
 receptionist:[-8.75,-1.15],visitor:[-5.7,-1.15],secretary:[-12.2,-.6],principal:[-17.2,-2.2],
 microphone:[-7.75,.15],announce:[-8.75,.15],lounge:[11.4,-1.2],lab:[-24.6,12.3],
};
// where the tour stops (site-local): Grevyn's mark at each beat
export const STOPS={
 greeting:[-5.0,.4],board:[-5.7,9.9],seat:[-38.5,-2.0],bench:[-33.2,-12.0],library:[36.9,.9],meter:[35.1,.95],bus:[62.6,-18.4],
 term:{player:[0,-10.6],guide:[-1.2,-10.2]},
};
