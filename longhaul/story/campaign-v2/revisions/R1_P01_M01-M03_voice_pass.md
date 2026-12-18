# Long Haul: The Way Back. Voice pass R1 (draft for tone check)

Scope: P01, M01, M02, M03. Draft dated 27 November 2026. Edition 2.1 source, manifest, PDFs and the built P01 are **not** changed yet. Apply this after you approve the tone.

Plot, lore, timeline, frame-up details, character boundaries, choices and ending rules are unchanged. Only the wording, filler and mission pacing changed.

## How IDs are handled

- **Every existing ID keeps its place.** A rewritten line keeps its original ID and order.
- **CUT** means the line was removed. Its ID is retired and never reused.
- **NEW** lines get the next free number in their scene. A note says where each one plays.
- The build script (`source/campaign_source.py`) currently numbers lines by position. Applying this pass needs explicit `id` fields (or a `retired` list) so that cuts and inserts don't shift later IDs. Nothing has been recorded yet, so this is the cheapest time to make that change.
- Stage and branch directions in [brackets] are never spoken.

## Built-game hooks to keep when applying (P01 is playable)

- The bench nickname reveals are found by text match in `campaign_source.py`. The new lines keep the matched phrases `you can call me Tay;` (B-009) and `I'm TayJ if` (B-012).
- `tests/school-tour-v2.test.mjs` reloads at bench line index 10 and expects Tay introduced and TayJ not yet introduced. Tay is still at B-009 and TayJ at B-012.
- Grevyn points at the bus sign on H-001 and at the timetable for every Grevyn line in P01.E. Both still hold.
- P01.D now matches the built opening: Cal checks in as a transfer and Ms. Ortega pages Grevyn out of Room 9. The old D-001 had her recognizing him from a class he hadn't attended yet.
- Bench target is 150–215 s. The new bench is 449 words against the old 474, so it should still land inside that range at natural pace. Re-time it with the reading-speed test.

---

# P01: The Window Seat (September 2085 to September 2086)

**Voice notes.** These characters are 15 and acting like it. They cut each other off, they're a bit mean in a loving way, and the slang is light: "like," "literally," "lowkey," "hard pass," "iconic," "bro." Nobody narrates their feelings, nobody thanks anyone twice, and adults don't get "sir."

The school register is now American (mom, schedule, class, office, cafeteria), to match ninth grade, freshman and sophomore. The physical timetable board stays because it's built; people just call it the schedule.

### P01.D: Someone who knows the way
[Foyer by the front office. Grevyn arrives from Room 9 after the intercom page.]

LH2-P01-D-001 | GREVYN [a little out of breath, friendly]: Hey. You're Callum? Ortega pulled me out of history for you. Which, honestly, thank you. We were doing the syllabus.

LH2-P01-D-002 | CAL [embarrassed]: Sorry. I didn't ask them to, like, page anybody.

LH2-P01-D-003 | GREVYN [waving it off]: No, please, keep being new. I'm Grevyn. Come on, your schedule's probably wrong. Everybody's is.

LH2-P01-D-004 | CAL [holding out the sheet]: Mine says Room 19. Is there... a Room 19?

### P01.E: The board makes sense if someone explains it
[At the board. A soft highlight stays on it. Pause if Cal leaves earshot.]

LH2-P01-E-001 | GREVYN [pointing at the board]: Okay, see the printed column? Ignore it, that's last year. The pen one's real.

LH2-P01-E-002 | CAL [reading]: History, Room... nine. Oh my god. I was about to go look for a second floor.

LH2-P01-E-003 | GREVYN [grinning]: There's no second floor. Ortega's been telling people that all week.

LH2-P01-E-004 | CAL [curious]: Why don't they just reprint it?

LH2-P01-E-005 | GREVYN [shrug, meaning it more than she lets on]: 'Cause then somebody has to admit the printed one's wrong. Easier to make everyone memorize the pen.

LH2-P01-E-006 | CAL [half laughing]: That's kind of insane.

LH2-P01-E-007 | GREVYN [teasing]: Yeah. You're gonna fit right in.

LH2-P01-E-008 | CUT (Orin and late arrivals. Ortega has already covered why he's late.)

LH2-P01-E-009 | CUT (lunch, cafeteria and bus card logistics)

LH2-P01-E-010 | CUT ("Room, food, way home" summary line)

LH2-P01-E-011 | GREVYN [nodding down the west hall]: Nine's at the end, past the lockers. There's an empty seat by me, window side. You can see the whole courtyard.

LH2-P01-E-012 | CAL [small, decided]: Okay. Yeah. I'll take the window.

### P01.A: The first shared lesson
[Room 9. This sets up the habit of keeping both versions of a record, which later becomes the investigation. Keep Grevyn's mom story; it's the most human thing in the scene.
New staging: A-001 to A-003 play as Cal steps inside the door, still standing, while Grevyn heads to her seat. Orin turns from the board. Blend to the seated two-shot only after A-003, once Cal sits. In the built game this means scene A starts on entering Room 9, not on reaching the chair.]

LH2-P01-A-001 | CAL [stopping just inside the door, unsure]: Sorry. Um... are you the teacher?

LH2-P01-A-002 | ORIN [turning from the board, friendly]: I am. Mr. Bell. And you must be Callum. The office warned me you were coming.

LH2-P01-A-003 | ORIN [dry, nodding toward the window]: It's probably a good idea for you to sit next to Grevyn. She already knows where everything is. You've only missed my opening joke, and it wasn't good.

LH2-P01-A-004 | GREVYN [whispering, pushing the cards over]: Okay, left card's a draft, right card's what got printed. We have to find what changed.

LH2-P01-A-005 | CAL [squinting]: They're... the same? Same date, same road. Both say it ended at six.

LH2-P01-A-006 | GREVYN: Keep going. Second paragraph.

LH2-P01-A-007 | CAL [catching it]: Oh. The draft has three names. People who got taken. The printed one just says the road reopened.

LH2-P01-A-008 | GREVYN [quietly pleased]: Right? Take the people out and it's a traffic report.

LH2-P01-A-009 | ORIN [to the room]: Somebody give me a difference. And not the font.

LH2-P01-A-010 | CAL [hand half up, committing halfway through]: Um. They don't disagree about the date. They disagree about... what counts? One of them just leaves the arrests out.

LH2-P01-A-011 | ORIN [taking it seriously]: Good. So the draft is the true one?

LH2-P01-A-012 | CAL [thinking]: Not automatically? We'd need something else. An arrest record. Or someone who was there.

LH2-P01-A-013 | GREVYN [jumping in]: And who wrote them. Could be the same person changing their mind. Or somebody changing it for them.

LH2-P01-A-014 | ORIN [approving]: That's the question. The date can be right and the story around it can still lie to you. Hang on to the original until you know.

LH2-P01-A-015 | CAL [low, to Grevyn]: I was fully going to fake having read the book today.

LH2-P01-A-016 | GREVYN [low]: You still can. Just not when he calls on you. He can smell it.

LH2-P01-A-017 | CAL: How'd you spot the names so fast?

LH2-P01-A-018 | GREVYN [plain, shrugging it off]: My mom's name was wrong on a housing form for, like, a year. Every office told her the form was right. 'Cause it was the form.

LH2-P01-A-019 | CAL: Did they ever fix it?

LH2-P01-A-020 | GREVYN: Eventually. She kept copies of literally everything. So. I check stuff now.

LH2-P01-A-021 | CAL [simple]: Okay. Then we keep both cards.

LH2-P01-A-022 | GREVYN [a small shared decision]: Both cards. You write, though. My handwriting looks like I'm mad at the paper.

LH2-P01-A-023 | ORIN [as the bell goes]: Finish your sentence, then lunch. Cards stay together. A loose page is very easy to misread.

LH2-P01-A-024 | GREVYN [already packing up]: Come eat with us. My friends are out at the bench. Beats wandering around reading door numbers.

### P01.F: Out through the west corridor

LH2-P01-F-001 | CAL [walking]: You sure? I don't wanna just show up at somebody's table.

LH2-P01-F-002 | GREVYN [casual]: It's a bench, not a job interview. Tayla's gonna feed you. TayJay's gonna ask what bus you take. Riped's gonna tell you it's the wrong bus.

LH2-P01-F-003 | CAL [dry]: Can't wait to get my bus reviewed.

LH2-P01-F-004 | GREVYN [laughing, nodding at the group]: You say that now. There. Put your bag by mine.

### P01.B: A whole bench
[Overlaps are fine. Let people talk over the ends of each other's lines. Captions still switch names only after B-009 and B-012. No flirting. Riped is genuinely funny here; don't telegraph anything.]

LH2-P01-B-001 | GREVYN [arriving]: Guys, this is Callum. He got the schedule with the fake second floor.

LH2-P01-B-002 | TAY [scooting over]: Oh no, Room 19? Sit, sit. I'm Tayla.

LH2-P01-B-003 | TAYJ [not looking up from her notebook]: TayJay. Room 19 got me too. It's basically a freshman ritual.

LH2-P01-B-004 | RIPED [grinning]: Riped. I would've had you there in like two minutes. Just saying.

LH2-P01-B-005 | CAL [dry, still settling]: You weren't there, though.

LH2-P01-B-006 | TAYJ [finally looking up]: Okay, he's got you.

LH2-P01-B-007 | TAY [holding out half a sandwich]: Did you eat? My dad packs like I'm feeding the whole bus.

LH2-P01-B-008 | CAL [a little embarrassed]: I already ate. In the office. Out of nerves.

LH2-P01-B-009 | TAY [easy]: Iconic. Take it anyway. And you can call me Tay; Tayla's what I get called at the dentist.

LH2-P01-B-010 | CAL: Thanks, Tay. I won't make it a whole thing.

LH2-P01-B-011 | TAY [light, with a boundary]: Emergency sandwich. Not a subscription.

LH2-P01-B-012 | TAYJ [heading off confusion]: And I'm TayJ if we're doing short names. Keep the J. We both tried being Tay for one week. Total chaos.

LH2-P01-B-013 | CAL [amused]: Tay, TayJ. Got it. I'm... Callum's fine. Or Cal. Whatever.

LH2-P01-B-014 | GREVYN [trying it out, no weight on it]: Cal. Okay. So how was your first real class, Cal?

LH2-P01-B-015 | CAL: Better once I quit pretending I knew what was going on.

LH2-P01-B-016 | RIPED [confident]: See, that's your mistake. Just sound sure. People stop asking.

LH2-P01-B-017 | GREVYN [not buying it]: Until somebody asks the next question.

LH2-P01-B-018 | TAYJ [tapping her notebook]: Or checks. Which is why I write the bus changes down instead of listening to him.

LH2-P01-B-019 | RIPED [wounded pride]: I got you home!

LH2-P01-B-020 | TAYJ [flat]: From the wrong town. On the wrong bus.

LH2-P01-B-021 | CAL [leaning in]: Wait, is that a radio? In the margin?

LH2-P01-B-022 | TAYJ [lighting up a little]: Receiver. Ours at home drops the station every time a delivery van goes by. I'm figuring out why.

LH2-P01-B-023 | CAL: So instead of hitting it, you... built a thing.

LH2-P01-B-024 | TAYJ [deadpan]: I did hit it first. The scientific method has steps.

LH2-P01-B-025 | RIPED [talking over the laugh]: It's the antenna, bro. Get a bigger antenna. I told you this.

LH2-P01-B-026 | TAYJ [firm, still calm]: And I told you I'm testing it before I decide. Let me finish.

LH2-P01-B-027 | CAL [handing her the floor back]: What happened when you took it outside?

LH2-P01-B-028 | TAYJ: Worked fine. So either it's the house or the van's a coincidence. I'm borrowing a meter from the library.

LH2-P01-B-029 | TAY [to Cal]: We're out here basically every day, by the way. If it rains, the covered bit by the office. You don't need Grevyn to bring you.

LH2-P01-B-030 | CAL [quiet, then quick]: I don't really know anybody here. Yet.

LH2-P01-B-031 | TAY [no pity in it]: You know four people. One of them has extra food. You're doing fine.

LH2-P01-B-032 | GREVYN [pulling him in]: Plus we need somebody new to argue with Riped. We're all tired.

LH2-P01-B-033 | RIPED [playing along, a little stung]: Wow. Okay. Next time you can all get lost by yourselves.

LH2-P01-B-034 | CAL [actually laughing]: Did that this morning. Hard pass.

LH2-P01-B-035 | TAYJ [standing, grabbing her bag]: I need to get to the loan desk before someone else takes the meter.

LH2-P01-B-036 | GREVYN [to Cal]: Come with. Then I'll show you the bus. You don't have to learn the whole school today.

LH2-P01-B-037 | CAL [relaxed now]: Yeah. Okay.

LH2-P01-B-038 | TAY [gathering wrappers]: Bring your own lunch tomorrow, Cal. I'm still packing the extra half, though.

LH2-P01-B-039 | GREVYN [quieter, just to him]: Hey. The seat by the window's yours, if you want it. For real.

LH2-P01-B-040 | CAL [easy]: Yeah. I'll be there.

*Change: B-039 no longer says "save me the window seat." The bible sets that phrase in early sophomore year, 2086, so it now arrives in P01.C. In 2085 Grevyn only offers him the seat.*

### P01.G: The way to the resource library

LH2-P01-G-001 | GREVYN [showing the desk]: Library. Books over there, loan desk here. They renamed it the "Resource Center" so nobody can find it.

LH2-P01-G-002 | CAL [recognizing the hall]: Wait, that's the hallway from the office. Okay. The map in my head just connected.

LH2-P01-G-003 | TAYJ [at the desk, triumphant]: Yes. The ugly green meter. Somebody actually brought it back.

LH2-P01-G-004 | CAL: Is that gonna tell you what's wrong with the radio?

LH2-P01-G-005 | TAYJ: It'll tell me one thing that isn't. That's enough for today. I'll show you tomorrow.

LH2-P01-G-006 | GREVYN [to Cal]: Okay, bus next. Then you know everything that actually matters here.

LH2-P01-G-007 | TAYJ [signing the book, waving them off]: Go. I have to find out who stole the leads. See you tomorrow, Cal.

### P01.H: The east gate
[The departure time is gone. The scene is about someone offering to wait with him.]

LH2-P01-H-001 | GREVYN [pointing at the sign]: East gate. This side's yours. Not that side. That one goes downtown and you'll end up at the diner.

LH2-P01-H-002 | CAL: I one hundred percent would've stood on the wrong side.

LH2-P01-H-003 | GREVYN: First day, you get a pass. After that I start charging.

LH2-P01-H-004 | CAL: Are you on this one too?

LH2-P01-H-005 | GREVYN [easy]: The one after. I'll wait with you till yours comes, though.

LH2-P01-H-006 | CAL [awkward, getting it out]: Thanks. For... all of it. I didn't really know how to ask somebody to, like, stick around.

LH2-P01-H-007 | GREVYN [plain]: You kind of just did. Tomorrow you show me you remember where we sit.

LH2-P01-H-008 | CAL [a real smile]: Window side. I got it.

### P01.C: Not strangers any more
[A dated card reads September 2086. The phrase is now an ordinary habit between them, which gives it weight when it becomes a code in P03.]

LH2-P01-C-001 | GREVYN [dropping her bag]: Cal. You saved it.

LH2-P01-C-002 | CAL [lifting his bag off the chair]: You texted me "save me the window seat" before I was even awake.

LH2-P01-C-003 | GREVYN [unbothered]: It's tradition now. You don't get to un-save it.

LH2-P01-C-004 | TAY [joining them]: Leave him alone. He found the room without the schedule this year.

LH2-P01-C-005 | CAL [dry]: I recognized, like, three walls.

LH2-P01-C-006 | TAYJ [pulling a photo out of her notebook]: Before you two get unbearable. End-of-year picture. I made everybody a copy.

LH2-P01-C-007 | CAL [looking]: Riped's pointing at something out of frame.

LH2-P01-C-008 | RIPED [unconcerned]: I was showing the guy where the light was.

LH2-P01-C-009 | TAYJ [deadpan]: He'd already taken three. We were there.

LH2-P01-C-010 | GREVYN [quieter, to Cal]: You don't look like you're about to apologize for sitting down anymore.

LH2-P01-C-011 | CAL [honest]: I was gonna bail after lunch that first day. Say I missed the bus. Get my mom to try a different school.

LH2-P01-C-012 | GREVYN [surprised]: Seriously? What stopped you?

LH2-P01-C-013 | CAL [simple, not a speech]: You made me sit down. And then you didn't just leave.

LH2-P01-C-014 | TAY [breaking it before it gets heavy]: Also the sandwich. Let's be honest.

LH2-P01-C-015 | CAL [laughing]: It was a really good sandwich.

LH2-P01-C-016 | ORIN [bringing the class back]: Photos away. Keep them somewhere safe, though. You'd be amazed how fast people start remembering a year differently.

LH2-P01-C-017 | GREVYN [low]: Still keeping both cards?

LH2-P01-C-018 | CAL [tapping the photo]: This one's fine on its own. But yeah. Both.

LH2-P01-C-019 | GREVYN [meaning it]: Good. If I ever stop asking questions, yell at me.

LH2-P01-C-020 | CAL: Deal. Same goes for me.

---

# Chapter 1: A Voice on the Road (2096)

**Adult voice notes.** Everyone uses contractions; the old draft had almost none. Each character has their own way of talking:
- **Cal:** short sentences. He deflects with dry jokes, and anxiety shows up as a missed breath, not a speech.
- **Tay:** warm and bossy, swears now and then, and says hard things directly.
- **TayJ:** uses radio protocol as a joke, deadpan, and slows down only for facts.
- **Riped:** quick and cocky, always has an answer; the tell is a laugh that comes a half-beat late.
- **Dain:** talks to engines more than to people.
- **Ness:** tired, thinks in numbers, polite but done.
- **Orin:** an older teacher, unhurried, still giving lessons, and his guilt sits under it.
- **The Road Force:** spare and tired, never mystical-pretty.

## M01: Another Delivery. Pacing and purpose (proposed)

**Problem.** Nothing in the old M01 touches the plot. The mission is four vehicle checks, eating, a 6 km loop, unloading and choosing a bed, on a 60-minute budget. The five years since P04 never come up: not Cal's wound, not Riped's habit of supplying routes, not the roads people now charge for. The only hook is a radio interference that sits in a stage direction.

**Proposed purpose.** Five years later, Cal is functioning but barely. The crew's routine shows who leans on whom. One ordinary run plants three things the plot needs:
1. Cal's leg still hurts from the 2091 shooting. This is scar evidence later.
2. Riped still offers routes, and TayJ still checks them. This quietly echoes P04 without accusing anyone.
3. Roads now have owners and tolls, which sets up M04 "A road belongs to somebody" and M05 "The Price of Help."

The mission ends on the radio interference that leads into M02.

**Proposed stages** (stage names kept):
1. **Ready the pickup:** one real fault. Dain hears the belt squeal, and replacing it is the playable task. The four-point check and the eating gate are cut. Bread on the bench is optional; Tay nags, nothing blocks.
2. **Deliver to the depot:** Riped's route runs through the quarry cut, which is now chained and charging. TayJ gives the low road as an alternative. Tay asks whether to ride with Cal or meet him at the depot; this is the existing ride-or-radio choice. The heat on the medicine is a reason to move, not a timer. Unload with Ness.
3. **Return for the night:** dinner with the crew. Sleeping somewhere is optional. Cut "choose a sleeping place" as a gate. The mission ends when the relay interference cuts in.

Budget: about 25–35 active minutes, down from 60. It's still an estimate until playtested.

### M01.A: Five years later

LH2-M01-A-001 | DAIN [head under the hood, listening]: Hear that? Squeal on the cold start. That belt's got about one more trip of pretending left in it.

LH2-M01-A-002 | CAL [dry]: Same.

LH2-M01-A-003 | TAY [packing her clinic bag, not looking up]: Belt got breakfast. Did you?

LH2-M01-A-004 | CAL [evasive]: I had coffee.

LH2-M01-A-005 | TAY [unmoved]: Coffee's not food, it's a personality. Bread's on the bench. Eat it where I can see you.

LH2-M01-A-006 | TAYJ [radio, mock-formal]: Dispatch to everybody in that garage who thinks breakfast is optional. That's two of you. Dain, I can hear you chewing on a wrench.

LH2-M01-A-007 | CAL [a real smile]: Morning, TayJ.

LH2-M01-A-008 | RIPED [walking in, spinning keys]: Relax, I mapped the run last night. Through the quarry cut, saves us half an hour. You're welcome.

LH2-M01-A-009 | DAIN [without looking up]: Great. Then the man who saved half an hour can carry the crate.

LH2-M01-A-010 | NEW, plays after A-009 | TAY [catching Cal favoring his leg as he climbs up]: Leg?

LH2-M01-A-011 | NEW | CAL [too fast]: Cold. It's fine once it warms up.

LH2-M01-A-012 | NEW | TAYJ [radio]: Quarry cut's been chained since spring. Somebody's charging to open it.

LH2-M01-A-013 | NEW | RIPED [shrugging]: So we pay the guy. Still faster.

LH2-M01-A-014 | NEW | TAYJ [radio, flat]: Pay him with what, the bandages? Take the low road. I'll stay on with you.

LH2-M01-A-015 | NEW | TAY [shouldering her bag; this leads into the ride-or-radio choice]: I'm going to the depot either way. Ride with you, or meet you there. Your call.

### M01.B: People still need things

LH2-M01-B-001 | NESS [clipboard, barely looking up]: Filters first. Medicine goes inside, out of the sun. It's already cooking out here.

LH2-M01-B-002 | TAY [businesslike]: And the bandages are for the clinic. Not for whoever's working the quarry chain this week.

LH2-M01-B-003 | NESS [a tired almost-laugh]: Tell him that. I tried. He wanted two filters to let our water truck through.

LH2-M01-B-004 | CAL [quiet]: How many came in this week?

LH2-M01-B-005 | NESS [honest]: Eleven. Seven beds. ...Honestly, I thought it'd be worse.

LH2-M01-B-006 | RIPED [cocky]: See? Under control.

LH2-M01-B-007 | TAYJ [radio]: She said eleven people and seven beds, Riped.

LH2-M01-B-008 | CAL [to Ness]: We can do another run before dark. Cots, if you've got room for them.

LH2-M01-B-009 | NEW, plays after B-008 | NESS [writing it down already]: Bring cots. I'll find the floor.

### M01.C: A place at the table
[End on the interference. Save before it.]

LH2-M01-C-001 | TAY [setting a boundary]: Heads up, I'm on clinic all day tomorrow. If you call, I might not pick up right away. That's not me ignoring you.

LH2-M01-C-002 | CAL [too quickly]: No, yeah. Obviously. You've got work.

LH2-M01-C-003 | TAYJ [gentle]: I'm on the relay tomorrow. Call me when you're out there. Like, actually call.

LH2-M01-C-004 | CAL [a pause, then admitting it]: It gets bad when it's quiet. When you're both out.

LH2-M01-C-005 | TAY [direct, kind]: Then say that, like you just did. And talk to Dain, he's right there. Eat. Sleep in a bed. I love you, but we can't be the only two people you talk to.

LH2-M01-C-006 | CAL [accepting]: I know. I'm trying.

LH2-M01-C-007 | RIPED [making light of it]: Hey. You've always got me. Sparkling company, no charge.

LH2-M01-C-008 | CAL [dry, not cruel]: "Sparkling." Sure.

LH2-M01-C-009 | NEW, plays after C-008 | TAYJ [frowning at her handset as a hiss rises]: ...That's not us. Something's on the relay band.

## M02: Cal. Pacing note

Stage 1 currently stacks three chores before the inciting incident: fuse, ground and three bands. Cut it to one repair (the fuse) and one tune; the third band is the one that catches her voice. Recording the 45-second transmission (stage 3) stays, because that's evidence.

### M02.A: The name

LH2-M02-A-001 | GREVYN [genuine recorded fragment, strained]: Cal. Save me the window seat. *(unchanged, canon)*

LH2-M02-A-002 | CAL [breath gone]: No. No, no, that's not...

LH2-M02-A-003 | TAYJ [radio]: Cal? Your mic's open. Talk to me.

LH2-M02-A-004 | CAL [short, breath catching]: It's her. I heard her. TayJ, that was her.

LH2-M02-A-005 | TAYJ [steady, slowing down]: Okay. Brake on first. Then tell me one thing you can see.

LH2-M02-A-006 | CAL [grounding]: The receiver light. It's amber. My hands are on the wheel.

LH2-M02-A-007 | GREVYN [fragment, weaker]: I can't keep it quiet much longer.

LH2-M02-A-008 | CAL [hurt under the hope]: Last thing she ever said to me was "stop calling."

*Fix: the old line, "She told me never to call again," misquoted the P04 call. Canon is "Stop calling me."*

### M02.B: Not an answer yet

LH2-M02-B-001 | ROAD [distant, clear, tired]: Those were her words. I carried them where a wire couldn't.

LH2-M02-B-002 | CAL [angry fear]: Who the hell is this?

LH2-M02-B-003 | ROAD [careful]: Something your road was built over. Someone who needs you to listen.

LH2-M02-B-004 | CAL [skeptical]: Wow. That's a really rehearsed way of not answering.

LH2-M02-B-005 | ROAD [accepting]: Then don't trust me. Keep the recording. Let your people pull it apart.

LH2-M02-B-006 | TAYJ [radio]: Already recording you, by the way.

LH2-M02-B-007 | ROAD [plain]: Good.

LH2-M02-B-008 | CAL [breath slowing]: If she's alive... why now? Five years, and why now?

### M02.C: A bearing through rock

LH2-M02-C-001 | RIPED [too fast]: It's a loop. Old recording from before. Somebody found a tape.

LH2-M02-C-002 | CAL [guarded]: She said she can't keep it quiet. She never said that. Not on any call.

LH2-M02-C-003 | RIPED [shrugging]: You got shot, man. Stuff gets scrambled.

LH2-M02-C-004 | TAYJ [cool]: Which is why I kept the audio. All of it.

LH2-M02-C-005 | TAY [radio]: You don't have to forgive her to find out if she's alive, Cal.

LH2-M02-C-006 | CAL [conflicted]: I don't even know what I'd say to her.

LH2-M02-C-007 | TAY [gentle]: So don't figure that out yet. Figure out if it's real.

LH2-M02-C-008 | CAL [deciding]: We check the source. That's it. That's all I'm saying yes to.

## M03: Check the Source. Pacing note

Stage 3 currently has the player "select a relay check-in itinerary," which is scheduling UI. Make it a single route pick on TayJ's paper map. The check-in-at-every-relay rule stays as a line, because it carries weight later: Cal's isolation and Riped's monitoring.

### M03.A: The date on the carrier

LH2-M03-A-001 | TAYJ [sorting paper logs]: The words could be old. The carrier can't be. This relay was dead until last winter.

LH2-M03-A-002 | CAL [measured]: So somebody sent it recently. Doesn't mean it was her.

LH2-M03-A-003 | TAYJ [approving]: Exactly. Two separate lines in my book. Don't let me smudge them.

LH2-M03-A-004 | RIPED [breezy]: You're all getting really worked up about static.

LH2-M03-A-005 | TAY [turning on him]: You're awfully sure for a guy who hasn't listened to it.

LH2-M03-A-006 | RIPED [the laugh comes a half-beat late]: I heard plenty five years ago.

LH2-M03-A-007 | CAL [to TayJ]: Play the whole log. No cuts.

LH2-M03-A-008 | TAYJ [firm]: That's the only way I keep them.

### M03.B: A teacher still asking

LH2-M03-B-001 | ORIN [recognizing him, slowly]: Callum Reed. Room 9, window seat. ...I'd hoped you'd gotten a lot farther from here than this.

LH2-M03-B-002 | CAL [careful]: Mr. Bell. Have you heard Grevyn's name on any of these channels?

LH2-M03-B-003 | ORIN [lifting a sheet]: A transfer reference. Three weeks ago. I didn't know whether to believe it. I still don't.

LH2-M03-B-004 | CAL [hope scaring him]: Can I see the original? Not a copy.

LH2-M03-B-005 | ORIN [a small smile, handing it over]: You did listen in my class.

LH2-M03-B-006 | RIPED [cutting in]: A name on a sheet isn't a person. We're burning fuel on a typo.

LH2-M03-B-007 | ORIN [level]: Then let it disappoint us honestly. Don't cross it out before you've read it.

LH2-M03-B-008 | CAL [quiet]: Thank you.

*Fix: the old B-001, "The window-seat pair... you both," addressed Grevyn, who isn't there.*

### M03.C: A search with limits

LH2-M03-C-001 | CAL [ANSWER branch; guarded]: I want to know who lied. That's it. I'm not promising some big reunion.

LH2-M03-C-002 | CAL [HELP branch; guarded]: If she needs help, I'll try. That doesn't make what she said okay.

LH2-M03-C-003 | TAY [shared]: You can want to help her and still be furious with her. People manage both all the time.

LH2-M03-C-004 | TAYJ [shared, tapping the map]: We check in at every relay. If one's dead, we go to the next mark. Nobody goes quiet.

LH2-M03-C-005 | RIPED [putting himself forward]: I'll ride with you. Somebody's gotta keep this practical.

LH2-M03-C-006 | CAL [a beat, reluctant]: Fine. You check in like everybody else.

LH2-M03-C-007 | ROAD [through the radio, brief]: Follow what you can check. I'll meet you where the signal ends.

LH2-M03-C-008 | CAL [to the road]: Great. You can start answering questions there.

---

## Change log

| Change | IDs |
|---|---|
| Retired (cut) | LH2-P01-E-008, E-009, E-010 |
| New | LH2-M01-A-010 to A-015, LH2-M01-B-009, LH2-M01-C-009 |
| Meaning or continuity fixes | P01-D-001 (matches the built check-in), P01-A-001 to A-003 (Cal asks who Orin is; Orin introduces himself as Mr. Bell and seats him by Grevyn), P01-B-039 and P01-C-002/003 (window-seat phrase moved to 2086), M02-A-008 (canon quote), M03-B-001 (Grevyn not present) |
| Invented time details removed | "since Monday," "fourteen-fifty," "five minutes before the library opens," "relay by noon," "schedule a check-in" |
| Plot-relevant times kept | "three weeks ago" (transfer reference), "last winter" (relay restart), "five years" |
| Net line count | P01 −3, M01 +8, M02 0, M03 0 |
