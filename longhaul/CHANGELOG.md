# Long Haul changelog

Newest first. In game: main menu → What's New. Source of truth: `js/changelog.js`.

## Since v2.6 (2026-11-29)

### New

- **TopHat Interactive.** Long Haul is now a TopHat Interactive game. The opening logo, the download page, the in-game credits and the account pages carry the new TopHat logo.
- **A new opening.** After "Click to start": the TopHat intro film, a photosensitive seizure warning, then the copyright and terms notice, each fading in and out before the loading screen. Any key or click moves on. With reduced motion on, the film and fades are skipped.
- **Your TopHat account has its own home** at accounts.tophatinteractive.co. Email links (confirm, reset, email change) open there, and **Manage account** in the game signs you straight in.
- **Long Haul is hosted at longhaul.tophatinteractive.co**, and the studio site is at tophatinteractive.co.
- **Crashes knock parts off.** Bumpers, headlights, tail lights and mirrors can come off in a crash and land on the road. Each part takes damage from blows near it: a hard hit can take it straight away, and smaller knocks add up. A smashed headlight no longer lights the road. Scraping along a wall at speed can snap off mirrors and lamps. A body repair puts everything back on.
- **A radiator can be knocked off its mounts.** A front hit that leaves the radiator battered can shear its mounts: it sags in the engine bay and drains its coolant in a minute or two, running or not, with green drips and a puddle where you stop. Take it out and refit it to stop the leak, then top up the coolant.
- **You're Cal in free roam and convoys**, the same detailed character as in The Way Back: walking, driving, riding along and in photos. His model loads in the background when a journey starts (the simple driver stands in for the first moments).
- **Convoy friends see everything about you**: the parts fitted to your vehicle, flat and missing wheels, dents, parts knocked off (they fall off on their screens too), a leaking radiator, open doors and hood, the cargo in the back, your brake lights, the dust and tyre smoke behind your wheels, engine smoke and steam, and whatever is in your hands.
- **Hear your convoy friends' trucks**: their engines rev with them as they pass (traffic and friends together, the nearest two), their horns sound from where they are, and riding along you hear their truck from the cab.
- **Use your convoy friends' vehicles like your own**: open and close their doors, hood and tailgate, pour in fuel, oil or coolant, swap wheels and engine-bay parts, patch the bodywork, load cargo into their truck and take things out of it. Get in at the wheel of a truck they've left parked and they hand you the keys: it's yours from then on, cargo and all (they can't lend you one they're driving; ride along instead).
- **Free roam starts you in a random vehicle**: any of 20 cars, pickups, vans and light trucks (never the box truck, water truck, school bus or semi). The same seed always gives the same vehicle. The Way Back still starts in the Brazos.

### Changed

- **The Way Back is the only story campaign.** The earlier campaign, The Return Trip, has been removed, along with its menu entry and saves. Free-roam journeys and Way Back saves are unaffected.
- The menu music now starts at the loading screen, so it doesn't play over the opening.
- The game says "TopHat account" everywhere it used to say "X-ORBIT account".

### Fixed

- **The Way Back was missing from the Play menu on the live site.** Its script wasn't being published; it is now.

## v2.6 · The Way Back (2026-11-28)

### New

- **The Way Back, the new story campaign.** The prologue is playable from the main menu and has its own save.
  - It opens on a short film (studio logo, title, dawn over the desert, set to the new "Prologue swell" score), then puts you on Cal's first day at Westhaven High: checking in at the office with Ms. Ortega, meeting the class, Mr. Bell's lesson in Room 9 and the window seat next to Grevyn.
  - Story items sit on real furniture and glow once you're close and can see them. Nothing is picked up or completed for you.
- **Two living towns for the prologue, Westhaven and Drywell.**
  - Each has a downtown grid with a ring road, curving suburban streets, loops and cul-de-sacs, and foothills, ranges and gravel country roads beyond.
  - People walk the pavements and stop to talk in small groups, some walking dogs on leads. Locals drive round town, cars sit in driveways and shop bays, and Westhaven has a police traffic stop going on at the kerb.
  - Distant buildings, cars and people are simplified so the towns stay smooth.
- **The Return Trip story mode.** Chapters 1–4 are playable on one fixed road with their own save. The journal shows your mission and objectives, hints on request, tapes to replay and your notes.
- **Every line is spoken.** A recorded take plays when there is one. Otherwise each character gets their own consistent voice, matched to their age and gender, with pace and pitch from the line's direction.
- **Real people.** Everyone in the story is a fully modelled, animated character.
  - Faces blink, look at you and move their mouths when they talk.
  - They walk, jog and run at proper speeds with their feet planted, sit, lean on walls and fidget when idle.
  - They drive with their hands on the wheel.
  - They wear layered clothes, hair and shoes.
- **Touch controls for phones and tablets.**
  - An on-screen stick, drag to look, and buttons that change with what you're doing.
  - Lite graphics by default on phones, with an automatic drop to Lite if the frame rate struggles.
  - Pinch to zoom the map, and landscape full screen. The game can be added to an iPhone or iPad home screen.
- **Inventory key:** tap it to open or close the inventory, or hold it for a quick look that closes when you let go.

### Changed

- Westhaven High School has been rebuilt from scratch for the prologue. It's now a full one-storey 1970s desert campus filling the town's central block, built from photographed textures.
  - Inside: a terrazzo foyer with the timetable board, reception and a trophy case. Locker-lined corridors lead to a working Main Office, Room 9 (desks, Orin's whiteboard lesson, the map cabinet and the window seat over the courtyard), five more classrooms, a science lab, the resource library, the canteen and kitchen, restrooms and a gym.
  - Outside: a shaded courtyard with the group's picnic table under a mesquite, desert planting, staff parking, the east-gate bus stop with the 14:50 sign, a flagpole, the marquee, basketball courts and a practice field.
- Westhaven's centre street now ends at the school's front gate. The diner, workshop and town hall moved across the street to face it, and the Reeds' house (No. 13) is on the north row.
- The prologue's dialogue has been rewritten so the students sound like real 15-year-olds. They interrupt each other, joke around and don't explain their feelings. Chapter 1's first three missions are rewritten in the script too, but those chapters aren't playable yet.
- Walking into Room 9 for the first time, Cal now asks who the teacher is. Mr. Bell introduces himself and tells Cal to sit next to Grevyn, then the lesson starts.
- "Save me the window seat" first comes up a year later, as something Grevyn texts Cal every morning. On the first day she only offers him the seat.
- People stand and sit up straight instead of leaning forward. When they talk, they gesture loosely with their hands around waist height instead of stepping in and pushing both hands at you.
- A new, much quieter UI. There are no more boxes and frames, just clean text over the world, and each thing has its own place.
  - **On screen while you play:** your objective (top left), messages (top right), a round radar (bottom left), and your speed and fuel or what's in your hands (bottom right). Prompts and subtitles sit bottom centre.
  - **Health and stamina** are thin arcs round the radar. Food, water and energy only appear beside it when they get low.
  - **Hold Status (Left Alt or O)** to see everything else for as long as you hold it: time, day, weather, money, your vehicle and trip, every need, and the key hints. On touch, tap the radar. Time, money and weather also show for a few seconds when they change.
  - **Truck warnings** stack above the speedometer only while something is actually wrong.
  - **Menus** are a simple column of words. Settings, the shop, the journal, the map and new journey open as one clean sheet. Conversations sit low on the screen so you can still see who you're talking to. The inventory slides in from the right.
- **26 vehicles instead of 3.** Every one is built to the same detail as the old pickup, with its own cab interior, working gauges, opening doors, hood and rear, an engine bay you can work on, and crash damage.
  - **Cars:** Corvina sedan, Corvina wagon (roof rack, lift gate), Corvina cab (taxi with a lit roof sign), Kestrel hatchback (front-wheel drive, 4-speed manual), Sable Crown full-size, Sable Crown Interceptor (police: black and white, light bar, push bar, big-block), Sable Country wagon (woodgrain sides, third row), Ardent coupe (vinyl roof, waterfall grille), and the Meridian as before.
  - **Pickups and 4x4s:** Brazos 150 (the starter) and the Poopmobile, a Brazos 150 escort truck (amber bar, OVERSIZE LOAD sign), Brazos 350 Crew Cab, Brazos 150 Ridgeback 4x4 (lifted, all-terrain tyres, bull bar, light bar), Mesa compact pickup, Brazos Cimarron 4x4 and the short Trailmaster utility (spare on the back).
  - **Vans:** Brazos Econo panel van (sliding side door, barn doors at the back), Brazos Club Wagon (windows and bench seats) and a high-roof Brazos medical van (stripes, beacons, a stretcher in the back).
  - **Trucks and heavy:** Brazos 350 stake bed and 450 wrecker (twin rear tyres), Brazos 700 box truck (roll-up door) and water truck (tank, catwalk, spray bar), the Westward school bus (stop arm, flashers, rows of bench seats), and the Cordell 9600 tractor (sleeper, chrome stacks and tanks, ten-speed, tandem rear axle).
- **Driving is more realistic, and every vehicle drives differently.**
  - Front-wheel, rear-wheel and four-wheel drive. A 4x4 pulls through sand where a two-wheel-drive truck digs in.
  - Automatic and manual gearboxes, from three speeds up to the tractor's ten. A manual cuts the drive on every shift, even when it shifts for you.
  - Big diesels rev slowly and pull hard low down. Light fours spin up quickly.
  - Tyres matter: off-road tyres grip on dirt and gravel, and heavy truck tyres slide later but more gently.
  - Heavy vehicles steer slowly, brake far less hard and take 12–16 seconds to reach 60 km/h. The bus and the trucks feel their weight.
  - The chase camera pulls back further for long and tall vehicles.
- Vehicles look much more like real sheet metal.
  - Body panels are smooth curved surfaces, with rolled shoulders, crowned roofs, gently bowed sides and rolled lips round the wheel openings. Only the real creases, panel gaps and glass edges stay sharp.
  - Clear-coated paint reflects the sky and loses its shine where it's rusted or sun-baked. Chrome is mirror-bright, and the glass is dark and reflective, as it looks from outside.
  - Headlamps have chrome reflectors behind clear fluted lenses.
  - Every vehicle has a soft contact shadow, so it sits on the ground instead of floating.
- **You need an account to play.** After the studio splash you sign in, or create an account with a username, email and password, or press Continue with Discord.
  - Your career, cloud save, achievements and leaderboard place belong to that account on every device.
  - A player who has signed in before can still play offline.
  - The Account screen lets you pick a new username, link an old X-ORBIT account so its journeys and save come with you, sign out, or delete your account.
  - A separate account page loads instantly, with no game. There you can change your username, email or password, connect Discord, sign out everywhere or delete your account.
    - It only opens through one-time links: the link in a confirmation, password-reset or email-change email, or a ten-minute link from Account → Manage account in the game.
    - Opening the page without a link, or with an old one, shows a locked screen, even on a signed-in browser.
  - Saves and journey reports are now tied to the signed-in account, so nobody can write to someone else's.
- Getting in works like a real car. Open the door first, then look at the seat behind it and press Use to get in. From the passenger side you slide across.
  - Q (or Door on touch) opens and closes your door from inside, and an open front door swings itself shut once you drive off.
  - When you get out, the driver's door stays open behind you.
- Every make has its own face, and each model line its own front, instead of one shared grille with lamps swapped in:
  - **Corvina:** a raked nose, flush halogens, wraparound indicators and a low slatted grille.
  - **Sable:** an upright face, a tall chrome egg-crate grille and stacked quad headlamps.
  - **Ardent:** a shark nose, a full-width waterfall grille and hidden headlamps whose doors fold away when you switch the lights on.
  - **Kestrel:** one black band carrying the lamps and grille.
  - **Brazos:**
    - 150: a two-tier chrome grille with round lamps in square bezels and BRAZOS across the hood.
    - 350 and the one-tons: rectangular lamps, a six-block grille and a big oval emblem.
    - Ridgeback: a blacked-out mesh face with four round lamps.
    - Cimarron: a fine-bar chrome grille with its name on it.
    - Econo vans: a raked short nose with chrome bars.
  - **Mesa:** a black egg-crate grille with MESA stamped above it.
  - **Trailmaster:** a flat body-colour face with tall slots and inset round lamps.
  - Sable and Ardent tail lamps are their own too: a full-width bar on the Sable, a ribbed full-width lamp on the Ardent.
- Parked cars, highway traffic and town traffic now draw from the whole roster. On the highway you'll now and then meet a box truck, a tractor, a water truck or the school bus.
- Clothes no longer cling to every curve of the body. Shirts hang straight across the chest and jeans have a proper front. Grevyn's school T-shirt is sage green instead of a colour close to her skin tone.

## v2.5 · Meridian (2026-11-16)

### New

- The Meridian Deluxe: a 1950 two-door in showroom condition, with a hand-built 6.0 L V12. About one parked car in 500 turns out to be one. It's glossy black with chrome everywhere (bullet-nose grille, round headlamps, wrap-around bumpers with tall guards, side spears) and whitewall tyres with chrome hubcaps. Every part is new and every tank full. It does 0–100 km/h in about 4.5 seconds, tops out near 280 km/h, grips harder and turns tighter than anything else on the road. The V12 only fits the Meridian.
- Sleeping in a convoy works together: everyone on the road has to be asleep, in a cab or a bed, before the night skips ahead. Until then you lie awake with a count of who's asleep ("1/3 asleep"), and the sleep key or Esc gets you back up. When the last one lies down, everyone wakes up together after the same number of hours, set by whoever needed the longest sleep.
- Paused convoy members count as asleep, so nobody waits on them. They don't get the rest, though: when they come back, the clock has moved on but their energy is where they left it.
- A new loading screen: the menu music starts as the Long Haul logo appears, a loading bar fills under it with tips that change as you wait, then "Press any key to start" takes you straight to the main menu.
- Serious injuries: once your health drops below a quarter you can't stand any more and have to crawl, slowly and flat on the ground (convoy friends see you crawling too). You get back on your feet once you've healed past about a third.
- Falls hurt: a jump never does, dropping off a roof does, and a cliff can kill you.
- Bad crashes sound like it: a hard hit makes a bone-crunching impact the moment it happens, and if it kills you a heart monitor flatlines as the journey ends. Every death ends on the flatline over the game-over screen.
- Thrown through the windscreen: a really hard head-on crash (about 125 km/h or more into something solid) cracks the windscreen and throws you out over the hood. The camera pulls out of the cab to follow you as you tumble through the air, hit the ground, bounce, roll and slide to a stop, slamming into anything in the way. If you survive, you get up (or crawl) from where you landed. If the crash killed you, the heart monitor flatlines and the journey ends only once you've come to rest.

### Changed

- Convoy drivers share one clock: the time of day and the weather are the same on every screen, all the time, not just when you join.
- The old start screen (the logo on the left with "Click or press any key to start") is gone.
- Hard crashes are dangerous: anything past about 70 km/h into something solid hurts badly. Around 100 km/h takes nearly half your health, 130 km/h leaves you barely alive and crawling, and 150 km/h or more is fatal.
- A crash at 100 km/h or more wrecks the vehicle: the engine is destroyed and stops, and a head-on hit smashes the radiator too. Swap the engine to get it going again.

### Fixed

- When a convoy friend got out of their truck, it vanished from everyone else's screen. It now stays parked where they left it, and you can't drive through it.
- Convoy friends' clocks and weather drifted apart after joining: pausing, sleeping and the weather changing at random put everyone at a different time of day.
- You couldn't die: health crept back up the moment it hit zero, before the game checked for death. A fatal crash, beating, stabbing or thirst now ends the journey.

## v2.4 · Convoy (2026-11-15)

### New

- Career & Achievements: lifetime totals across every journey (distance driven, journeys, days on the road, places found, fuel bought, pursuits escaped, passengers delivered, time played) and 18 achievements to unlock.
- X-ORBIT accounts: when you're signed in (Account on the main menu), your journeys and achievements are saved to your account and add up across every device you play on. Signed out, your career stays on this browser.
- Account screen (main menu): sign in to any X-ORBIT account with its username or email and password, or sign out. Long Haul only uses an account signed in here, never your X-ORBIT sign-in, and doesn't change it. Each account keeps its own career and achievements.
- Global leaderboard: compete with other X-ORBIT players for the longest journey, the most total distance and the most days survived. Your journey is added as you drive.
- Convoys (multiplayer): drive the same road with up to 5 friends. Start a convoy from the pause menu and share its 5-letter code; friends join from the main menu and start right behind you. You see each other's vehicles, name tags and how far ahead or behind everyone is. Supplies, loot, strangers and damage stay your own.
- Cloud saves: when you're signed in, your journey is saved to your account and picks up on any device. If the account holds a newer or different journey than this device, the main menu offers it.
- You have a body: a driver at the wheel who turns it with the steering, seen in chase view and photo mode (from the cab, everything but the head). On foot it shows up in photo mode.
- Convoy drivers sit in their trucks instead of driving empty ones, and walk around as people on foot.
- Convoy trucks are solid: you can bump, shunt and crash into each other's trucks, and you can't walk through each other any more.
- Ride along: walk up to a convoy friend's truck and press E to ride in a free seat. You see the road from the passenger seat (C switches to chase view), they see you sitting next to them, and F gets you out once they've stopped. Your own truck stays where you left it.
- Convoy voice chat: turn voice on in the Convoy screen to talk to everyone else in the convoy who has it on. Open mic or push to talk (hold V). Mute your mic, set the volume in Settings › Audio, and see who's talking: their name tag turns green with a speaker over their truck, their row lights up in the convoy panel, and a bar there shows when you're being heard. Players who can't connect directly are put through the X-ORBIT voice relay.
- Chase camera zoom: the mouse wheel (or + and −) moves the chase camera closer or further back while you drive or ride. It's remembered, and also in Settings › Camera.
- Taking damage flashes the edges of the screen red: a scrape barely flickers, a beating or a bad crash glares.
- Pausing no longer drops you from a convoy: you stay where you stopped, and a pause sign shows next to your name for everyone else until you carry on.
- Maps: a minimap in the top-left corner, and the full map on M (drag to move, wheel to zoom, C to centre). They only show the road you've actually driven, your off-road tracks and the places you've discovered, so nobody gets a head start.
- The Digimap (sold at fuel stations, $65): carry it and your map shows the road ahead and the next open fuel, garage, diner and motel. The catch: while you carry it, far fewer of those places ahead are still open. Most turn out to have closed down long ago, leaving only their slab. Drop it and they come back to normal.
- Convoy drivers show up on the minimap and the map, with a pause sign when they've paused.
- The maps show the ground in its real colours (sand, scrub, rock) along everywhere you've been. The rest stays dark, and with a Digimap the road ahead is half-revealed.
- Engine trouble you can see: a failing engine smokes from under the hood, thicker as it gets worse, and an overheating one puffs steam. When an engine finally blows there's a low bang, a burst of black smoke, and it shuts off and smoulders for a while.
- A rare menu track: about 1 time in 50, the title screen plays "Get Me Out Of Here (Demo Ver.)" by Michael Lester instead of a Jaobi song.

### Changed

- A tidier main menu: Play, Career, Settings and What's New, with Account and Credits underneath. Play holds Continue, Singleplayer, Convoy and Controls / How to Play. Career shows your stats and achievements beside the global leaderboard.
- M now opens the map. Muting all sound has moved to Settings › Audio only.

### Fixed

- The flashlight pointed backwards when held in your hands: its lit lens shone straight at you as a big white disc. It now points where you look, and the beam starts just past the lens.
- The flashlight's beam stayed behind, floating where you got into a vehicle. It's now put away while you drive or ride, and comes back on when you get out.
- The flashlight was very dim. It's now about four times brighter, with a wider, longer beam.
- Topping up engine oil actually works. The oil filler cap is now bright yellow and easier to aim at. The prompt says to hold the key. Oil pours twice as fast (about 2 seconds a litre). It pours straight from a bottle in your pockets if your hands are empty. And the dipstick has "Hold to add oil" next to "Check oil".

## v2.3.1 (2026-11-15)

### New

- Crash damage you can see: panels dent and crumple where you hit, paint scrapes back to bare metal, a hard front hit or a roll cracks the windscreen, and sparks and debris fly off the impact. Dents deepen with repeated hits, stay with the vehicle when you save, and a repair kit straightens them out.
- Crash sounds: sheet metal crunching as panels fold, a grinding screech when you scrape along something, the windscreen cracking and debris pattering down. Bullets now land with a thud in the dirt, a ricochet off walls and vehicles, or a hit on a person.
- Crash physics: a blow now pitches and rolls the vehicle as well as spinning it, and scraping along a wall or another car drags speed off with a shower of sparks.

### Changed

- The Brazos (and the Poopmobile) has a more true-to-life body: rounded front corners, a sculpted shoulder crease, a rolled-under rocker, proper fender cut-outs over the wheels with a rolled edge, a crowned hood and roof and a more raked windscreen.
- Guns are held up and aimed where you look, kick back when they fire, and every shot shows a muzzle flash, a tracer and a puff of dust (or blood) where the round lands. The knife jabs forward when you stab.
- Number keys 1–6 now take that pocket's item straight into your hands (they used to only select the pocket). Press the same key again to put it away, or another to swap; what you were holding goes back to its pocket.
- The menu music is credited to its artist, Jaobi, on the Credits screen and in the now-playing line.
- The Credits screen lists the people behind the game: 1Vortexx (creator and developer) and contributors Michael Lester, ZeeAnimate and $GlitzerX$.

### Fixed

- Guns gave no sign of firing: they were carried like any loose object and nothing came out of the barrel.
- Bullets passed through the ground. Rounds now stop at hills and the road as well as at walls and vehicles.
- The wheel arches were filled in, leaving the tyres tucked under flat slab sides. They are open now.
- Loading the truck bed only worked when looking almost straight down into it. Aim anywhere over the bed, over a side rail or at the closed tailgate to secure what you're holding; things already in the bed can still be picked out.

## v2.3 – Self-Defence (2026-11-15)

### New

- You leave home with a hunting knife in your pocket. Take it in hand (Q) and press LMB to stab; three good stabs put someone down.
- Handgun (9mm, 15 rounds) and AK-47 (7.62, 30 rounds, fully automatic). Hold one and press LMB to fire (hold it for the AK), R to reload. Walls, buildings and vehicles stop bullets.
- 9mm and 7.62 ammo boxes. Reloading takes rounds from boxes in your pockets or lying within reach.
- Guns turn up rarely: about one start house in three keeps a handgun on the kitchen table, a few hide an AK-47 in the garage, and both show up in homes, garages, motels, diners, junkyards and wrecks along the road. Ammo boxes are more common and appear on their own.
- Big-block V8: the engine in roadblock pursuit cars. Wreck one and it's yours to strip.

### Changed

- Roadblock pursuit cars now run a big-block V8, so they are much quicker than a stock Brazos (about 190 km/h flat out against your 154). Lose them in the bends or wreck them.
- Hitchhikers turn on you more often, and some don't want your money: they pull a knife while you drive and keep stabbing until you stop and get out, fight back (E), or get away. Once you're out, they come after you on foot.
- When a passenger threatens you, you can fight back with your knife or pull a gun instead of paying.
- People who are hostile now visibly carry a knife.

## v2.2 – Photo Op (2026-11-15)

### New

- Photo mode: press P while playing. The world freezes, the HUD hides and the camera flies free (WASD, Space / Q up and down, Shift faster, mouse wheel zoom).
- In photo mode, click or press Enter to save a clean screenshot as a PNG to your downloads, and press M to release or recapture the mouse.
- The Poopmobile: a red-and-white 1969 farm pickup whose paint, chipped bed, rusty bumpers and P O O P tailgate come from photos of a real truck. One journey in a thousand starts with it instead of the Brazos (try world seed 276).
- This What's New screen.

### Changed

- Jacks turn up far more often: tool loot favours them, abandoned homes and repair shops often have one lying around, and recoverable cars frequently have a jack left by the driver's door.
- There is a good chance of a spare jack on the driveway next to your starting truck.
- P no longer opens the pause menu (Esc still does).

## v2.1 – Strangers (2026-11-15)

### New

- People on the road: walking, animated strangers with collision who can sit in vehicle seats.
- Hitchhikers: pick them up, talk to them, drive them to where they are going for a fare, or tell them to get out. Some are not what they seem.
- Roadblocks: armed checkpoints that either demand a toll or try to rob you. Pay, refuse, ram through or go around off-road – and live with the outcome.
- Pursuits: other drivers using the same vehicle physics chase you down after you run a roadblock; they can crash, be disabled and break through barricades.
- Dialogue panel, subtitles, a Talk key (E) and encounter sounds that fade with distance.
- New Journey option to turn hostile strangers off.

### Changed

- Encounters are placed along the road from the world seed, so the same seed always meets the same strangers.
- Tolls and robberies take cash and supplies from your pockets, hands and secured cargo all at once, or not at all.
- Saves move to version 4; older journeys load unchanged.

## v2.0.1 – Tune-up (2026-11-14)

### New

- Menu music: three original tracks by Jaobi play on the title screen, with a now-playing label.
- Sound effects for doors, the ignition, switches, the parking brake and more.

### Fixed

- The chase camera aimed the wrong way far from the start, leaving the vehicle out of frame.
- The now-playing label no longer lingers over the game after you start a journey.
- Hint notifications showed their icon twice.
- The windscreen was too dusty to see through comfortably.

## v2.0 – The Long Road (2026-11-13)

### New

- Rebuilt from the ground up as a semi-realistic 3D desert road-trip survival sandbox.
- An endless seeded desert road with homes, gas stations, garages, diners, motels, junkyards and roadside wrecks to explore and loot.
- Day and night, heat, rain and dust storms.
- A worn 1978 Brazos pickup with real suspension, a gearbox (automatic or manual), fuel, oil, coolant, battery and wear – and a recoverable old sedan to find.
- Engines, batteries, radiators and wheels you can remove and fit by hand with a wrench and a jack. A missing or dead part stops the truck.
- Walk, sprint, crouch and jump. Pick up, carry, throw and rotate anything loose; six pockets; secure cargo in the truck bed.
- Hunger, thirst, energy and health; sleep in a bed or the cab.
- Shops and fuel pumps that take your cash.
- Main menu, New Journey with difficulty and seed, pause, settings (graphics, camera, controls, HUD, audio, accessibility), inventory and game over.
- Lite mode for slower computers, and saves that keep everything where you left it.

## v1.0 (2026-10-27)

### New

- Long Haul arrives in X-ORBIT.
