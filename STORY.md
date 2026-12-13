# How the North Pole changes between visits

`story.js` is the one file that decides what is different each time a child looks. The page reads it when someone taps to connect and every ten minutes after. Change only `story.js` (and add a line to `story-log.md`); never touch `app.js`, the pictures or anything else for a routine change.

The file must stay exactly this shape: `window.NP_STORY = { ...JSON... };` with valid JSON inside (double quotes, no trailing commas, no comments).

| Key | What it does | Allowed values |
|---|---|---|
| `updated` | Any new text makes open pages pick the change up | Date and time of the change, always different from last time |
| `ticker` | Extra news lines in the red strip, shown first | 0 to 6 short lines, at most 90 characters each |
| `snow` | How hard it snows | 0.3 (a few flakes) to 2.2 (heavy); 1 is normal |
| `sky` | The colour the northern lights keep coming back to at night. The biggest change she can see at a glance | one of `green` (the usual), `pink`, `gold`, `blue`, `purple` |
| `aurora` | How bright the northern lights are | 0.6 (faint) to 1.6 (very bright); 1 is normal |
| `pace` | How often something happens (a parade of parcels, carol singers, the clock striking, a snowball fight, the dinner bell, calves racing about, and so on). The page starts these by itself; this only speeds them up or slows them down | 0.5 (calm) to 2 (busy); 1 is normal, about one every 20 seconds |
| `stable.herd` | Grown reindeer in the paddock. Keep it small, 6 to 8: she asked for fewer reindeer, so each one is easier to watch | 3 to 12 |
| `stable.calves` | Calves that follow a grown reindeer. Keep it at 3 | 0 to 4 |
| `stable.gather` | Where the herd mostly stands | 0 to 3 of: `fire`, `barn-door`, `snowman`, `gate`, `meadow`, `paddock-west`, `paddock-mid`, `paddock-east`, `meadow-west`, `meadow-near`, `school-yard` |
| `stable.flightEvery` | Seconds between flight-training runs | 20 to 600 |
| `stable.flightTeam` | Reindeer per training run. Usually 1 or 2 | 1 to 3 |
| `stable.elves` | Elves at the stables | 3 to 12 |
| `stable.props` | Things put down at the stables | up to 4 of `{ "k": thing, "at": place }`; places: `paddock-west`, `paddock-mid`, `paddock-east`, `meadow-west`, `meadow-near`, `school-yard` |
| `town.visitors` | Most reindeer that visit the Town Square at once. They fly in over the river and land, or walk in, stroll about, then walk off or take off again | 2 to 4 |
| `town.visitEvery` | Seconds between visits | 20 to 90 |
| `town.elves` | Elves walking in the square. Keep it calm: 9 to 13 | 6 to 24 |
| `town.skaters` | Elves skating on the rink | 0 to 9 (5 is calm) |
| `town.play` | How often the elves have a snowball fight or build a snowman: 1 is every few minutes, 2 twice as often, 0 never | 0 to 3 |
| `town.props` | Things put down in the square. Usually none, at most one: she asked for a calmer square with room for the eye to rest | up to 2 of `{ "k": thing, "at": place }`; places: `west-yard`, `west-lane`, `far-west`, `east-yard`, `east-lane`, `far-east`, `by-the-sleigh` |

The page also changes by itself every day until Christmas, with no help from this file: more trees get lights, new decorations go up around the village and on the hills, and a new kind of happening joins in. Each day's new lights are switched on shortly after someone connects. Ticker lines may say that more lights went up or that the elves have been decorating, but must not promise a particular new thing on a particular day.

Things (`k`): `snowman`, `haybales`, `carrots`, `sled`, `gifts`, `minitree`, `lantern`, `igloo`, `buckets`, `bellarch`, `cocoa`. (`snowfort` still works in the Town Square; at the stables the page leaves it out, because the elves build a real one there, see below.) An optional `"s"` between 0.7 and 1.3 makes one smaller or larger. One thing per place. Anything the page does not recognise is ignored, so a typo makes a thing vanish rather than break the page.

The reindeer camera also shows Santa's house, front left, with a Christmas tree in the tower window. Its big front window looks into the sitting room: a fire in the fireplace, a cat asleep on the rug, and a big green armchair by the window where someone in a red suit sits reading a book (he turns a page, looks up and out of the window, has a sip of cocoa). The chair is empty while the special visitor is out in the Town Square. The fire really burns (its flames keep changing). In the tower room under the tree there is a heap of wrapped presents with bows, a teddy bear sitting on one, a toy soldier and a drum; a second small teddy sits further back. Ticker lines may mention any of these. After dark there is one fireworks show soon after the page is opened (only one each time it is opened, so do not promise more). The page does all of this by itself. Ticker lines may mention the house, the tree in the tower window, the smoke from its chimney, the fire, the cat, the armchair, and that somebody is reading by the fire. They must still never name him or say that Santa was seen: say "someone", "somebody is home", "a reader in the big green chair". Do not mention shadows in the window any more: there are none now.

One reindeer at the stables is special: snow white, with golden antlers and hooves and a red harness. The page shows her by itself, in the paddock and sometimes leading the reindeer that fly into the Town Square. Ticker lines may mention the white reindeer with the golden antlers. She has no name yet: do not give her one.

## Rules that never change

- Reindeer are the favourite: every change must alter something at the stables (where the herd gathers, how many, calves, a new thing in the paddock, flight training), and say so in a ticker line.
- Santa is never mentioned as being seen, and is never added. No Rudolph, no red noses, no names or characters from films, shows, songs or books. The reindeer names on the stable doors (Dasher, Dancer, Prancer, Vixen, Comet, Cupid, Donner, Blitzen) are fine.
- Ticker lines are for a seven-year-old: kind, cheerful, nothing scary, no real people, places or brands, and no children's names.
- She loves watching the reindeer fly off from the stables and then finding them in the Town Square, so reindeer must always be visiting the square: keep `town.visitors` at 2 or more and `town.visitEvery` at 90 or less.
- The Town Square stays uncluttered: 9 to 13 elves, about 5 skaters, usually nothing put down there. Put new things at the stables instead.
- Do not repeat the arrangement from the last three entries in `story-log.md`.
- Every change must be noticeable at a glance, not only in the details: on every run change `sky` to a colour that differs from the current one, and move `snow` by at least 0.5 from its current value (above 1.3 it visibly snows harder; 1.8 and up is a real snowfall). Say what the sky and the snow are doing in a ticker line.

## The log

Add one line at the top of the list in `story-log.md` for every change: date and time (Pacific), then what changed in a few words.

The flight school has its own practice sleigh at the reindeer stables: a plain green open sleigh with an empty bench, parked by the FLIGHT TRAINING arch. It never carries presents (the big red sleigh in the Town Square is the one being filled). Several times an hour two reindeer in harness and the white reindeer are hitched to it by two elves, pull it through the arch, fly a round and land again. The page does this by itself. Ticker lines may mention the practice sleigh, the team being hitched up, the take-off through the arch and the landing; never say it carries presents, and never say who rides in it (nobody does).

The elves build a snow fort in the flight-school yard at the reindeer stables (right-hand side, beside the Flight School shed), and the page does this by itself: since Dec 13 the fort stands finished, and from Dec 14 it is lit up (a string of coloured lamps and a garland along its front wall, glowing blocks of ice on the battlements, a gold star over the gate). Every time someone connects, the crew sets the last three blocks on the tower, the flag goes up within about half a minute, the elves cheer, and two of them stay inside looking out over the wall. Ticker lines may say the snow fort in the flight-school yard is finished, or mention its red flag; do not say it is still being built. Do not put a `snowfort` thing at the stables, and keep `school-yard` free of big things (a `lantern` or `minitree` there is fine). A snowman stands guard at the front left of the fort with a bucket for a hat, a broom and a pile of snowballs, and the crew's two shovels and a red bucket stand by the stack of blocks; they are always there, so do not put a story thing on those two spots (the flight-school yard itself is still free).

Boats work the stream in the Town Square, and the page does this by itself: an elf poles a little boat along the water, about one a minute, and it passes under the bridge. Every so often one puts in at the wooden landing stage just left of the bridge. A red boat brings parcels and two elves come down the steps to carry them up to the square; a green or blue boat is the ferry, and elves step off it and others step on. The story does not switch the boats on or off and has no setting for them, but ticker lines may mention them ("the gift boat is in", "the ferry is running"). The three gift boats that used to sit moored in the stream are gone: they are the boats that move now. Nobody but elves rides a boat. Each boat is a planked wooden boat with a curled bow, a hanging lantern, a little lit fir tree, garlands, a string of coloured lamps and a red pennant; the gift boat also carries a sack of toys with a teddy looking out. The landing stage has a bell (it rings twice when a boat comes alongside), a sign with a gilt boat on it, a keg, crates, a ring buoy and lamps along its handrail. None of this needs anything from the story.

**What the page changes by itself on set dates (do not contradict these in the ticker, and do not announce one before its date).** Dec 13: the snow fort is finished. Dec 14: the fort is lit up. Dec 15: the sleigh in the square is dressed with fir garlands, red bows and coloured lamps. Dec 16: a tree boat joins the boats on the stream, carrying a tall lit Christmas tree. Dec 17: two snow statues stand in front of the fort, a snow reindeer and a snow bear. Dec 18: an arch of fir and lamps with a gold star stands over the back of the sleigh, and it has brass bells and gold stars. Dec 22: lamps along the sleigh's runners, lanterns and a wreath. Dec 24: the sleigh is full to the top and a great gold star is lit over it. On each of those mornings a ticker line may say so in plain words. The page also puts its own "New this morning" line first in the ticker on those days.
